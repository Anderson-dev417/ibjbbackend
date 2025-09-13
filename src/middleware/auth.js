import jwt from 'jsonwebtoken';
import pool from '../config/database.js';

// Middleware para verificar token JWT
export const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({ error: 'Token de acesso requerido' });
    }

    // Verificar token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Buscar usuário na base de dados
    const [users] = await pool.execute(
      'SELECT id, nome, email, ativo FROM administradores WHERE id = ?',
      [decoded.id]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Usuário não encontrado' });
    }

    const user = users[0];

    if (!user.ativo) {
      return res.status(401).json({ error: 'Conta desativada' });
    }

    // Adicionar usuário ao request
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Token inválido' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expirado' });
    }
    
    console.error('Erro na autenticação:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

// Middleware opcional para verificar token (não obrigatório)
export const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      req.user = null;
      return next();
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    const [users] = await pool.execute(
      'SELECT id, nome, email, ativo FROM administradores WHERE id = ? AND ativo = true',
      [decoded.id]
    );

    req.user = users.length > 0 ? users[0] : null;
    next();
  } catch (error) {
    req.user = null;
    next();
  }
};

// Função para registrar atividade do usuário
export const logActivity = async (adminId, acao, detalhes = null) => {
  try {
    await pool.execute(
      'INSERT INTO logs_atividade (admin_id, acao, detalhes) VALUES (?, ?, ?)',
      [adminId, acao, detalhes]
    );
  } catch (error) {
    console.error('Erro ao registrar atividade:', error);
  }
};

// Middleware para atualizar último acesso
export const updateLastAccess = async (req, res, next) => {
  if (req.user) {
    try {
      await pool.execute(
        'UPDATE administradores SET ultimo_acesso = CURRENT_TIMESTAMP WHERE id = ?',
        [req.user.id]
      );
    } catch (error) {
      console.error('Erro ao atualizar último acesso:', error);
    }
  }
  next();
};

// Função para gerar token JWT
export const generateToken = (payload) => {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: '24h' // Token expira em 24 horas
  });
};

// Função para verificar força da senha
export const validatePassword = (password) => {
  const errors = [];

  if (password.length < 6) {
    errors.push('Senha deve ter pelo menos 6 caracteres');
  }

  if (!/[a-z]/.test(password)) {
    errors.push('Senha deve conter pelo menos uma letra minúscula');
  }

  if (!/[A-Z]/.test(password)) {
    errors.push('Senha deve conter pelo menos uma letra maiúscula');
  }

  if (!/\d/.test(password)) {
    errors.push('Senha deve conter pelo menos um número');
  }

  return {
    valid: errors.length === 0,
    errors
  };
};