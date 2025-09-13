# Sistema de Biblioteca IBJB - Backend

Backend para o sistema de gerenciamento da biblioteca da Igreja Batista Jardim Brasil.

## 🚀 Funcionalidades

- ✅ Autenticação JWT
- ✅ Gestão de administradores
- ✅ Gestão de livros (CRUD completo)
- ✅ Gestão de categorias
- ✅ Upload de imagens
- ✅ Exportação para Excel
- ✅ Sistema de logs de atividade
- ✅ Rate limiting e segurança
- ✅ Paginação e filtros

## 🛠️ Tecnologias

- **Node.js** - Runtime JavaScript
- **Express.js** - Framework web
- **MySQL** - Base de dados
- **JWT** - Autenticação
- **Bcrypt** - Hash de senhas
- **Multer** - Upload de arquivos
- **ExcelJS** - Exportação Excel
- **Helmet** - Segurança HTTP
- **CORS** - Cross-Origin Resource Sharing

## 📦 Instalação

### Desenvolvimento Local

```bash
# Instalar dependências
npm install

# Configurar variáveis de ambiente
cp .env.example .env

# Executar em desenvolvimento
npm run dev

# Executar em produção
npm start
```

### Deploy no Railway

1. Conecte seu repositório ao Railway
2. Configure as variáveis de ambiente no painel do Railway
3. O deploy será automático

## 🔧 Variáveis de Ambiente

```env
# MySQL Railway
DB_HOST=gondola.proxy.rlwy.net
DB_PORT=18067
DB_NAME=railway
DB_USER=root
DB_PASSWORD=LIPMcfBxlPpWTzUvIhZRVjRCfwWYBkNX
DB_URL=mysql://root:LIPMcfBxlPpWTzUvIhZRVjRCfwWYBkNX@gondola.proxy.rlwy.net:18067/railway

# JWT
JWT_SECRET=ibjb_biblioteca_secret_key_2024

# Porta da API (Railway define automaticamente)
PORT=3001

# Ambiente
NODE_ENV=production
```

## 📚 Endpoints da API

### Autenticação
- `POST /api/auth/login` - Login
- `POST /api/auth/register` - Registrar admin (autenticado)
- `GET /api/auth/verify` - Verificar token
- `POST /api/auth/refresh` - Renovar token
- `POST /api/auth/change-password` - Alterar senha
- `POST /api/auth/logout` - Logout

### Administradores
- `GET /api/admin` - Listar administradores
- `POST /api/admin` - Criar administrador
- `PUT /api/admin/:id` - Editar administrador
- `DELETE /api/admin/:id` - Remover administrador
- `GET /api/admin/logs` - Logs de atividade

### Livros
- `GET /api/books` - Listar livros (com filtros e paginação)
- `GET /api/books/view/:id` - Buscar livro por ID
- `POST /api/books` - Cadastrar livro
- `PUT /api/books/:id` - Editar livro
- `DELETE /api/books/:id` - Remover livro
- `GET /api/books/export/excel` - Exportar para Excel

### Categorias
- `GET /api/categories` - Listar categorias
- `POST /api/categories` - Criar categoria
- `PUT /api/categories/:id` - Editar categoria
- `DELETE /api/categories/:id` - Remover categoria

### Sistema
- `GET /api/status` - Status da API
- `GET /api/health` - Status da base de dados

## 🔐 Administrador Padrão

```
Email: admin@ibjb.com
Senha: admin123
```

**⚠️ Importante: Altere a senha padrão após o primeiro login!**

## 📁 Estrutura do Projeto

```
src/
├── config/
│   └── database.js          # Configuração MySQL
├── middleware/
│   └── auth.js              # Middleware de autenticação
├── routes/
│   ├── auth.js              # Rotas de autenticação
│   ├── admin.js             # Rotas de administradores
│   ├── books.js             # Rotas de livros
│   └── categories.js        # Rotas de categorias
└── server.js                # Servidor principal
```

## 🛡️ Segurança

- Rate limiting (100 req/15min geral, 5 login/15min)
- Helmet para headers de segurança
- Validação de dados com express-validator
- Hash de senhas com bcrypt
- JWT com expiração
- CORS configurado
- Sanitização de inputs

## 📊 Logs e Monitoramento

- Todos os logs são gravados na tabela `logs_atividade`
- Morgan para logs HTTP
- Tratamento de erros centralizado
- Health check endpoint

## 🚀 Deploy

### Railway
1. Faça push do código para o GitHub
2. Conecte o repositório no Railway
3. Configure as variáveis de ambiente
4. Deploy automático

### Outras Plataformas
- Heroku: Configure buildpack Node.js
- DigitalOcean: Use PM2 para process management
- AWS: Configure EC2 + RDS MySQL

## 📝 Licença

Este projeto é propriedade da Igreja Batista Jardim Brasil.