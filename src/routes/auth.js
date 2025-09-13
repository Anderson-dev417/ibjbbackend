import express from 'express';
import bcrypt from 'bcryptjs';
import { body, validationResult } from 'express-validator';
import pool from '../config/database.js';
import { 
  generateToken, 
  authenticateToken, 
  logActivity, 
  updateLastAccess 
} from '../middleware/auth.js';

const router = express.Router();

// Validações
const loginValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Email inválido'),
  body('password')
    .isLength({ min: 1 })
    .withMessage('Senha é obrigatória')
];

const registerValidation = [
  body('nome')
    .isLength({ min: 2 })
    .withMessage('Nome deve ter pelo menos 2 caracteres')
    .trim(),
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Email inválido'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Senha deve ter pelo menos 6 caracteres')
];

// Login
router.post('/login', loginValidation, async (req, res) => {
  try {
    // Verificar erros de validação
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const { email, password } = req.body;

    // Buscar usuário
    const [users] = await pool.execute(
      'SELECT id, nome, email, senha, ativo FROM administradores WHERE email = ?',
      [email]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Credenciais inválidas' });
    }

    const user = users[0];

    // Verificar se a conta está ativa
    if (!user.ativo) {
      return res.status(401).json({ error: 'Conta desativada. Entre em contato com o administrador.' });
    }

    // Verificar senha
    const validPassword = await bcrypt.compare(password, user.senha);
    if (!validPassword) {
      return res.status(401).json({ error: 'Credenciais inválidas' });
    }

    // Atualizar último acesso
    await pool.execute(
      'UPDATE administradores SET ultimo_acesso = CURRENT_TIMESTAMP WHERE id = ?',
      [user.id]
    );

    // Gerar token
    const token = generateToken({
      id: user.id,
      email: user.email,
      nome: user.nome
    });

    // Registrar login
    await logActivity(user.id, 'Login realizado', `IP: ${req.ip}`);

    res.json({
      message: 'Login realizado com sucesso',
      token,
      user: {
        id: user.id,
        nome: user.nome,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Erro no login:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Registrar novo administrador (apenas para admins autenticados)
router.post('/register', authenticateToken, registerValidation, async (req, res) => {
  try {
    // Verificar erros de validação
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const { nome, email, password } = req.body;

    // Verificar se email já existe
    const [existing] = await pool.execute(
      'SELECT id FROM administradores WHERE email = ?',
      [email]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: 'Email já está em uso' });
    }

    // Hash da senha
    const hashedPassword = await bcrypt.hash(password, 10);

    // Inserir novo administrador
    const [result] = await pool.execute(
      'INSERT INTO administradores (nome, email, senha) VALUES (?, ?, ?)',
      [nome, email, hashedPassword]
    );

    // Registrar atividade
    await logActivity(req.user.id, 'Registrou novo administrador', `"${nome}" (${email})`);

    res.status(201).json({
      message: 'Administrador registrado com sucesso',
      id: result.insertId
    });
  } catch (error) {
    console.error('Erro no registro:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Verificar token válido
router.get('/verify', authenticateToken, updateLastAccess, (req, res) => {
  res.json({
    message: 'Token válido',
    user: {
      id: req.user.id,
      nome: req.user.nome,
      email: req.user.email
    }
  });
});

// Refresh token
router.post('/refresh', authenticateToken, async (req, res) => {
  try {
    // Gerar novo token
    const newToken = generateToken({
      id: req.user.id,
      email: req.user.email,
      nome: req.user.nome
    });

    res.json({
      message: 'Token renovado com sucesso',
      token: newToken
    });
  } catch (error) {
    console.error('Erro ao renovar token:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Alterar senha
router.post('/change-password', authenticateToken, [
  body('currentPassword')
    .isLength({ min: 1 })
    .withMessage('Senha atual é obrigatória'),
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('Nova senha deve ter pelo menos 6 caracteres')
], async (req, res) => {
  try {
    // Verificar erros de validação
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const { currentPassword, newPassword } = req.body;

    // Buscar senha atual
    const [users] = await pool.execute(
      'SELECT senha FROM administradores WHERE id = ?',
      [req.user.id]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    // Verificar senha atual
    const validPassword = await bcrypt.compare(currentPassword, users[0].senha);
    if (!validPassword) {
      return res.status(401).json({ error: 'Senha atual incorreta' });
    }

    // Hash da nova senha
    const hashedNewPassword = await bcrypt.hash(newPassword, 10);

    // Atualizar senha
    await pool.execute(
      'UPDATE administradores SET senha = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?',
      [hashedNewPassword, req.user.id]
    );

    // Registrar atividade
    await logActivity(req.user.id, 'Alterou senha', null);

    res.json({ message: 'Senha alterada com sucesso' });
  } catch (error) {
    console.error('Erro ao alterar senha:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Logout (opcional - para invalidar token no cliente)
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    // Registrar logout
    await logActivity(req.user.id, 'Logout realizado', `IP: ${req.ip}`);
    
    res.json({ message: 'Logout realizado com sucesso' });
  } catch (error) {
    console.error('Erro no logout:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

export default router;