import express from 'express';
import pool from '../config/database.js';
import { authenticateToken, logActivity } from '../middleware/auth.js';

const router = express.Router();

// Listar categorias com contagem de livros
router.get('/', async (req, res) => {
  try {
    const [categorias] = await pool.execute(`
      SELECT 
        c.*,
        COUNT(l.id) as total_livros
      FROM categorias c
      LEFT JOIN livros l ON c.id = l.categoria_id
      GROUP BY c.id
      ORDER BY c.nome
    `);

    res.json(categorias);
  } catch (error) {
    console.error('Erro ao buscar categorias:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Criar categoria
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { nome, cor = '#3B82F6' } = req.body;

    if (!nome) {
      return res.status(400).json({ error: 'Nome da categoria é obrigatório' });
    }

    // Verificar se já existe
    const [existing] = await pool.execute('SELECT id FROM categorias WHERE nome = ?', [nome]);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Categoria já existe' });
    }

    const [result] = await pool.execute(
      'INSERT INTO categorias (nome, cor) VALUES (?, ?)',
      [nome, cor]
    );

    await logActivity(req.user.id, 'Criou categoria', `"${nome}"`);

    res.status(201).json({
      message: 'Categoria criada com sucesso',
      id: result.insertId
    });
  } catch (error) {
    console.error('Erro ao criar categoria:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Atualizar categoria
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { nome, cor } = req.body;

    if (!nome) {
      return res.status(400).json({ error: 'Nome da categoria é obrigatório' });
    }

    // Verificar se existe
    const [existing] = await pool.execute('SELECT nome FROM categorias WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Categoria não encontrada' });
    }

    // Verificar se o novo nome já existe (exceto para a própria categoria)
    const [duplicate] = await pool.execute(
      'SELECT id FROM categorias WHERE nome = ? AND id != ?',
      [nome, id]
    );
    if (duplicate.length > 0) {
      return res.status(400).json({ error: 'Já existe uma categoria com este nome' });
    }

    await pool.execute(
      'UPDATE categorias SET nome = ?, cor = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?',
      [nome, cor, id]
    );

    await logActivity(req.user.id, 'Editou categoria', `"${existing[0].nome}" → "${nome}"`);

    res.json({ message: 'Categoria atualizada com sucesso' });
  } catch (error) {
    console.error('Erro ao atualizar categoria:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Deletar categoria
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Verificar se existe e buscar nome
    const [categoria] = await pool.execute('SELECT nome FROM categorias WHERE id = ?', [id]);
    if (categoria.length === 0) {
      return res.status(404).json({ error: 'Categoria não encontrada' });
    }

    // Verificar se tem livros
    const [livros] = await pool.execute('SELECT COUNT(*) as count FROM livros WHERE categoria_id = ?', [id]);
    if (livros[0].count > 0) {
      return res.status(400).json({ 
        error: `Não é possível excluir a categoria "${categoria[0].nome}" pois ela possui ${livros[0].count} livro(s) cadastrado(s).`
      });
    }

    await pool.execute('DELETE FROM categorias WHERE id = ?', [id]);

    await logActivity(req.user.id, 'Removeu categoria', `"${categoria[0].nome}"`);

    res.json({ message: 'Categoria removida com sucesso' });
  } catch (error) {
    console.error('Erro ao remover categoria:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

export default router;