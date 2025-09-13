import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import ExcelJS from 'exceljs';
import pool from '../config/database.js';
import { authenticateToken, logActivity } from '../middleware/auth.js';

const router = express.Router();

// Configurar __dirname para ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuração do multer para upload de imagens
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '_' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Apenas imagens são permitidas (JPEG, PNG, WebP)'));
    }
  }
});

// Listar livros com filtros e paginação
router.get('/', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 12,
      search,
      categoria,
      autor
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    
    let query = `
      SELECT 
        l.*,
        c.nome as categoria_nome,
        c.cor as categoria_cor
      FROM livros l
      JOIN categorias c ON l.categoria_id = c.id
      WHERE 1=1
    `;
    
    const params = [];

    if (search) {
      query += ` AND (l.titulo LIKE ? OR l.autor LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }

    if (categoria) {
      query += ` AND c.nome = ?`;
      params.push(categoria);
    }

    if (autor) {
      query += ` AND l.autor LIKE ?`;
      params.push(`%${autor}%`);
    }

    // Contar total
    const countQuery = query.replace(
      'SELECT l.*, c.nome as categoria_nome, c.cor as categoria_cor',
      'SELECT COUNT(*) as total'
    );
    
    const [countResult] = await pool.execute(countQuery, params);
    const total = countResult[0].total;

    // Buscar livros com paginação
    query += ` ORDER BY l.criado_em DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), offset);

    const [livros] = await pool.execute(query, params);

    res.json({
      livros,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Erro ao buscar livros:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Buscar livro por ID
router.get('/view/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const [livros] = await pool.execute(`
      SELECT 
        l.*,
        c.nome as categoria_nome,
        c.cor as categoria_cor
      FROM livros l
      JOIN categorias c ON l.categoria_id = c.id
      WHERE l.id = ?
    `, [id]);

    if (livros.length === 0) {
      return res.status(404).json({ error: 'Livro não encontrado' });
    }

    res.json(livros[0]);
  } catch (error) {
    console.error('Erro ao buscar livro:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Criar novo livro
router.post('/', authenticateToken, upload.single('imagem_capa'), async (req, res) => {
  try {
    const {
      titulo,
      autor,
      categoria_id,
      isbn,
      editora,
      ano_publicacao,
      descricao,
      quantidade = 1,
      localizacao
    } = req.body;

    if (!titulo || !autor || !categoria_id) {
      return res.status(400).json({ error: 'Título, autor e categoria são obrigatórios' });
    }

    const imagem_capa = req.file ? req.file.filename : null;

    const [result] = await pool.execute(`
      INSERT INTO livros (
        titulo, autor, categoria_id, isbn, editora, ano_publicacao,
        descricao, imagem_capa, quantidade, disponivel, localizacao
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      titulo, autor, categoria_id, isbn || null, editora || null,
      ano_publicacao || null, descricao || null, imagem_capa,
      quantidade, quantidade, localizacao || null
    ]);

    await logActivity(req.user.id, 'Cadastrou livro', `"${titulo}" por ${autor}`);

    res.status(201).json({
      message: 'Livro cadastrado com sucesso',
      id: result.insertId
    });
  } catch (error) {
    console.error('Erro ao cadastrar livro:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Atualizar livro
router.put('/:id', authenticateToken, upload.single('imagem_capa'), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      titulo,
      autor,
      categoria_id,
      isbn,
      editora,
      ano_publicacao,
      descricao,
      quantidade,
      localizacao
    } = req.body;

    // Buscar livro atual
    const [livroAtual] = await pool.execute('SELECT * FROM livros WHERE id = ?', [id]);
    if (livroAtual.length === 0) {
      return res.status(404).json({ error: 'Livro não encontrado' });
    }

    const livro = livroAtual[0];
    const imagem_capa = req.file ? req.file.filename : livro.imagem_capa;

    // Calcular disponível baseado na diferença de quantidade
    const novaQuantidade = parseInt(quantidade) || livro.quantidade;
    const diferenca = novaQuantidade - livro.quantidade;
    const novoDisponivel = Math.max(0, livro.disponivel + diferenca);

    await pool.execute(`
      UPDATE livros SET
        titulo = ?, autor = ?, categoria_id = ?, isbn = ?, editora = ?,
        ano_publicacao = ?, descricao = ?, imagem_capa = ?, quantidade = ?,
        disponivel = ?, localizacao = ?, atualizado_em = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      titulo || livro.titulo,
      autor || livro.autor,
      categoria_id || livro.categoria_id,
      isbn || livro.isbn,
      editora || livro.editora,
      ano_publicacao || livro.ano_publicacao,
      descricao || livro.descricao,
      imagem_capa,
      novaQuantidade,
      novoDisponivel,
      localizacao || livro.localizacao,
      id
    ]);

    // Remover imagem antiga se uma nova foi enviada
    if (req.file && livro.imagem_capa) {
      const oldImagePath = path.join(__dirname, '../../uploads', livro.imagem_capa);
      if (fs.existsSync(oldImagePath)) {
        fs.unlinkSync(oldImagePath);
      }
    }

    await logActivity(req.user.id, 'Editou livro', `"${titulo || livro.titulo}"`);

    res.json({ message: 'Livro atualizado com sucesso' });
  } catch (error) {
    console.error('Erro ao atualizar livro:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Deletar livro
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Buscar livro para pegar o nome e imagem
    const [livros] = await pool.execute('SELECT titulo, imagem_capa FROM livros WHERE id = ?', [id]);
    if (livros.length === 0) {
      return res.status(404).json({ error: 'Livro não encontrado' });
    }

    const livro = livros[0];

    // Deletar livro
    await pool.execute('DELETE FROM livros WHERE id = ?', [id]);

    // Remover imagem se existir
    if (livro.imagem_capa) {
      const imagePath = path.join(__dirname, '../../uploads', livro.imagem_capa);
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }

    await logActivity(req.user.id, 'Removeu livro', `"${livro.titulo}"`);

    res.json({ message: 'Livro removido com sucesso' });
  } catch (error) {
    console.error('Erro ao remover livro:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Exportar para Excel
router.get('/export/excel', authenticateToken, async (req, res) => {
  try {
    const [livros] = await pool.execute(`
      SELECT 
        l.titulo,
        l.autor,
        c.nome as categoria,
        l.isbn,
        l.editora,
        l.ano_publicacao,
        l.quantidade,
        l.disponivel,
        l.localizacao,
        l.criado_em
      FROM livros l
      JOIN categorias c ON l.categoria_id = c.id
      ORDER BY l.titulo
    `);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Acervo IBJB');

    // Cabeçalhos
    worksheet.columns = [
      { header: 'Título', key: 'titulo', width: 30 },
      { header: 'Autor', key: 'autor', width: 25 },
      { header: 'Categoria', key: 'categoria', width: 15 },
      { header: 'ISBN', key: 'isbn', width: 15 },
      { header: 'Editora', key: 'editora', width: 20 },
      { header: 'Ano', key: 'ano_publicacao', width: 8 },
      { header: 'Quantidade', key: 'quantidade', width: 12 },
      { header: 'Disponível', key: 'disponivel', width: 12 },
      { header: 'Localização', key: 'localizacao', width: 15 },
      { header: 'Cadastrado em', key: 'criado_em', width: 15 }
    ];

    // Adicionar dados
    livros.forEach(livro => {
      worksheet.addRow({
        ...livro,
        criado_em: new Date(livro.criado_em).toLocaleDateString('pt-BR')
      });
    });

    // Estilizar cabeçalho
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE3F2FD' }
    };

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=acervo_ibjb.xlsx');

    await workbook.xlsx.write(res);
    res.end();

    await logActivity(req.user.id, 'Exportou acervo', 'Exportação para Excel');
  } catch (error) {
    console.error('Erro ao exportar:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

export default router;