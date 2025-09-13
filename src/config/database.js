import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// Configuração do pool de conexões
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  acquireTimeout: 60000,
  timeout: 60000,
  reconnect: true,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

// Função para testar conexão
export const testConnection = async () => {
  try {
    const connection = await pool.getConnection();
    console.log('✅ Conexão com MySQL estabelecida');
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ Erro ao conectar com MySQL:', error.message);
    return false;
  }
};

// Função para criar tabelas
const createTables = async () => {
  const connection = await pool.getConnection();
  
  try {
    // Tabela de categorias
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS categorias (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nome VARCHAR(100) NOT NULL UNIQUE,
        cor VARCHAR(7) NOT NULL DEFAULT '#3B82F6',
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    // Tabela de livros
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS livros (
        id INT AUTO_INCREMENT PRIMARY KEY,
        titulo VARCHAR(255) NOT NULL,
        autor VARCHAR(255) NOT NULL,
        categoria_id INT NOT NULL,
        isbn VARCHAR(20),
        editora VARCHAR(100),
        ano_publicacao YEAR,
        descricao TEXT,
        imagem_capa VARCHAR(255),
        quantidade INT NOT NULL DEFAULT 1,
        disponivel INT NOT NULL DEFAULT 1,
        localizacao VARCHAR(100),
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE RESTRICT,
        INDEX idx_titulo (titulo),
        INDEX idx_autor (autor),
        INDEX idx_categoria (categoria_id)
      )
    `);

    // Tabela de administradores
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS administradores (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nome VARCHAR(100) NOT NULL,
        email VARCHAR(100) NOT NULL UNIQUE,
        senha VARCHAR(255) NOT NULL,
        ativo BOOLEAN DEFAULT TRUE,
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        ultimo_acesso TIMESTAMP NULL
      )
    `);

    // Tabela de logs
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS logs_atividade (
        id INT AUTO_INCREMENT PRIMARY KEY,
        admin_id INT NOT NULL,
        acao VARCHAR(100) NOT NULL,
        detalhes TEXT,
        data_hora TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (admin_id) REFERENCES administradores(id) ON DELETE CASCADE,
        INDEX idx_admin (admin_id),
        INDEX idx_data (data_hora)
      )
    `);

    console.log('✅ Tabelas criadas/verificadas com sucesso');
  } catch (error) {
    console.error('❌ Erro ao criar tabelas:', error);
    throw error;
  } finally {
    connection.release();
  }
};

// Função para inserir dados iniciais
const insertInitialData = async () => {
  const connection = await pool.getConnection();
  
  try {
    // Verificar se já existem categorias
    const [categories] = await connection.execute('SELECT COUNT(*) as count FROM categorias');
    
    if (categories[0].count === 0) {
      // Inserir categorias padrão
      const defaultCategories = [
        ['Teologia', '#3B82F6'],
        ['Devocionais', '#10B981'],
        ['Biografia', '#F59E0B'],
        ['Família', '#EF4444'],
        ['Jovens', '#8B5CF6'],
        ['Infantil', '#F97316'],
        ['Apologética', '#06B6D4'],
        ['História', '#84CC16'],
        ['Ficção Cristã', '#EC4899'],
        ['Estudos Bíblicos', '#6B7280']
      ];

      for (const [nome, cor] of defaultCategories) {
        await connection.execute(
          'INSERT INTO categorias (nome, cor) VALUES (?, ?)',
          [nome, cor]
        );
      }
      console.log('✅ Categorias padrão inseridas');
    }

    // Verificar se já existe administrador
    const [admins] = await connection.execute('SELECT COUNT(*) as count FROM administradores');
    
    if (admins[0].count === 0) {
      // Inserir administrador padrão
      const bcrypt = await import('bcryptjs');
      const hashedPassword = await bcrypt.hash('admin123', 10);
      
      await connection.execute(
        'INSERT INTO administradores (nome, email, senha) VALUES (?, ?, ?)',
        ['Administrador', 'admin@ibjb.com', hashedPassword]
      );
      console.log('✅ Administrador padrão criado (admin@ibjb.com / admin123)');
    }

  } catch (error) {
    console.error('❌ Erro ao inserir dados iniciais:', error);
    throw error;
  } finally {
    connection.release();
  }
};

// Função principal de inicialização
export const initDatabase = async () => {
  try {
    await testConnection();
    await createTables();
    await insertInitialData();
    console.log('🎉 Base de dados inicializada completamente');
  } catch (error) {
    console.error('❌ Erro ao inicializar base de dados:', error);
    throw error;
  }
};

export default pool;