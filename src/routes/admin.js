import express from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/database.js';
import { authenticateToken, logActivity } from '../middleware/auth.js';

const router = express.Router();

// Listar administradores
router.get('/', authenticateToken, async (req, res) => {
  try {
    const [admins] = await pool.execute(`
      SELECT id, nome, email, ativo, criado_em, ultimo_acesso
      FROM administradores
      ORDER BY nome
    `);

    res.json(admins);
  } catch (error) {
    console.error('Erro ao buscar administradores:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Criar administrador
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { nome, email, password, ativo = true } = req.body;

    if (!nome || !email || !password) {
      return res.status(400).json({ error: 'Nome, email e senha são obrigatórios' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Senha deve ter pelo menos 6 caracteres' });
    }

    // Verificar se email já existe
    const [existing] = await pool.execute('SELECT id FROM administradores WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Email já está em uso' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await pool.execute(
      'INSERT INTO administradores (nome, email, senha, ativo) VALUES (?, ?, ?, ?)',
      [nome, email, hashedPassword, ativo]
    );

    await logActivity(req.user.id, 'Criou administrador', `"${nome}" (${email})`);

    res.status(201).json({
      message: 'Administrador criado com sucesso',
      id: result.insertId
    });
  } catch (error) {
    console.error('Erro ao criar administrador:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Atualizar administrador
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { nome, email, password, ativo } = req.body;

    if (!nome || !email) {
      return res.status(400).json({ error: 'Nome e email são obrigatórios' });
    }

    // Verificar se existe
    const [existing] = await pool.execute('SELECT nome, email FROM administradores WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Administrador não encontrado' });
    }

    // Verificar se email já existe (exceto para o próprio usuário)
    const [duplicate] = await pool.execute(
      'SELECT id FROM administradores WHERE email = ? AND id != ?',
      [email, id]
    );
    if (duplicate.length > 0) {
      return res.status(400).json({ error: 'Email já está em uso' });
    }

    let query = 'UPDATE administradores SET nome = ?, email = ?, ativo = ?, atualizado_em = CURRENT_TIMESTAMP';
    let params = [nome, email, ativo];

    // Atualizar senha se fornecida
    if (password) {
      if (password.length < 6) {
        return res.status(400).json({ error: 'Senha deve ter pelo menos 6 caracteres' });
      }
      const hashedPassword = await bcrypt.hash(password, 10);
      query += ', senha = ?';
      params.push(hashedPassword);
    }

    query += ' WHERE id = ?';
    params.push(id);

    await pool.execute(query, params);

    await logActivity(req.user.id, 'Editou administrador', `"${existing[0].nome}" → "${nome}"`);

    res.json({ message: 'Administrador atualizado com sucesso' });
  } catch (error) {
    console.error('Erro ao atualizar administrador:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Deletar administrador
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Não permitir que o usuário delete a si mesmo
    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ error: 'Você não pode excluir sua própria conta' });
    }

    // Verificar se existe
    const [admin] = await pool.execute('SELECT nome FROM administradores WHERE id = ?', [id]);
    if (admin.length === 0) {
      return res.status(404).json({ error: 'Administrador não encontrado' });
    }

    await pool.execute('DELETE FROM administradores WHERE id = ?', [id]);

    await logActivity(req.user.id, 'Removeu administrador', `"${admin[0].nome}"`);

    res.json({ message: 'Administrador removido com sucesso' });
  } catch (error) {
    console.error('Erro ao remover administrador:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Listar logs de atividade
router.get('/logs', authenticateToken, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    // Contar total
    const [countResult] = await pool.execute('SELECT COUNT(*) as total FROM logs_atividade');
    const total = countResult[0].total;

    // Buscar logs
    const [logs] = await pool.execute(`
      SELECT 
        l.*,
        a.nome as admin_nome
      FROM logs_atividade l
      JOIN administradores a ON l.admin_id = a.id
      ORDER BY l.data_hora DESC
      LIMIT ? OFFSET ?
    `, [parseInt(limit), offset]);

    res.json({
      logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Erro ao buscar logs:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

export default router;