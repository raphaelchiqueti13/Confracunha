# VIVA+ — Carteira Nacional do Doador

Aplicação web demonstrativa baseada no documento conceitual VIVA+ (agosto de 2026). O projeto inclui interface React/Vite, API REST Express e persistência SQL com SQLite. O protótipo foi mantido e corrigido sem substituir a arquitetura existente.

## Funcionalidades presentes

- Cadastro e login com senha protegida por `bcryptjs` e JWT com validade de 8 horas.
- Perfis públicos limitados a doadores; perfis `admin` e `hemocenter` exigem provisionamento manual por um responsável.
- Carteira digital com histórico e níveis Bronze (1), Prata (3), Ouro (5) e Diamante (10), calculados somente a partir de doações validadas.
- QR temporário assinado pelo servidor, com validade de 20 segundos e endpoint de verificação para demonstração. Não substitui identificação presencial nem integração oficial.
- Consulta e busca de hemocentros demonstrativos, campanhas, agendamentos e cancelamento.
- Preferências de notificação persistidas no banco.
- Área institucional com indicadores agregados, criação de campanhas e validação de doações, protegida por papel de usuário.
- Registro de auditoria, chaves estrangeiras, índices SQL e migração aditiva de colunas para bases anteriores.
- Interface responsiva, identidade visual vermelha, tema claro/escuro, painel de acessibilidade, controle de escala de texto, alto contraste, redução de animações, sublinhado de links e atalho `Alt + Shift + A`.
- Widget VLibras carregado do serviço oficial, quando disponível pela internet.
- Cabeçalhos básicos de segurança, limite de tentativas nos endpoints de autenticação/QR, validação de entrada e CORS configurável.

## Requisitos

- Node.js 20+ recomendado
- npm
- Linux: ferramentas de compilação (`build-essential`, `python3`, `make`, `g++`) podem ser necessárias para `better-sqlite3`

## Executar em desenvolvimento

Na pasta `viva_plus`:

```bash
npm install
cp .env.example .env
```

Edite `.env` e configure `JWT_SECRET` com um segredo aleatório longo. Gere um valor com:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Depois execute:

```bash
npm run db:init   # opcional; o servidor também inicializa o banco automaticamente
npm start
```

Acesse `http://localhost:5173`. A API responde em `http://localhost:3001/api/health`; o Vite encaminha `/api` ao backend durante o desenvolvimento.

## Build e execução de produção

```bash
npm install
npm run build
```

Configure `NODE_ENV=production`, `JWT_SECRET` (mínimo de 32 caracteres aleatórios), `DATABASE_PATH` e `CORS_ORIGINS` no ambiente de execução. Em Linux/macOS:

```bash
NODE_ENV=production npm run start:production
```

O servidor Express entrega o conteúdo de `dist/` em produção e as rotas `/api` no mesmo host. Use HTTPS por meio de um proxy reverso confiável. Não exponha o modo de desenvolvimento na internet.

## Banco de dados

O banco é criado em `database/viva.sqlite` por padrão. O caminho pode ser alterado em `DATABASE_PATH`. O esquema é mantido em `database/schema.sql` e contém:

- `users`
- `donation_records`
- `hemocenters`
- `appointments`
- `campaigns`
- `audit_logs`

Na primeira inicialização são criadas três unidades **fictícias** para demonstração, com endereços não utilizáveis como referência real. Substitua-as por dados oficiais verificados antes de qualquer piloto.

## Criar acesso institucional local

O cadastro público sempre cria papel `donor`. Para testes locais, crie uma conta normal e atribua manualmente o papel no SQLite:

```sql
UPDATE users SET role = 'admin' WHERE email = 'seu-email-de-teste@exemplo.com';
```

Saia e entre novamente para receber um token com o novo papel. Nunca ofereça essa operação por uma rota pública.

## Limitações e segurança antes de uso real

Este é um protótipo acadêmico funcional, não um serviço de saúde pronto para produção. Não insira dados pessoais ou clínicos reais.

- Hemocentros e horários iniciais são fictícios; confirme os dados antes de publicar.
- Não há integração real com Gov.br, sistemas clínicos de hemocentros, transporte público, notificações externas ou políticas de benefícios.
- O QR é um token temporário para demonstração. A rota de verificação não autentica uma pessoa presencialmente e não substitui documento oficial.
- O tipo sanguíneo autodeclarado nunca é considerado validado automaticamente.
- A aptidão para doar é decidida exclusivamente pela equipe de saúde responsável.
- O token JWT do protótipo é guardado no armazenamento do navegador; uma implantação com dados reais deve avaliar sessão em cookie `HttpOnly`, `Secure` e `SameSite`, proteção contra CSRF/XSS e gestão de sessões.
- O limitador de tentativas é em memória e adequado apenas para uma instância demonstrativa; em produção distribuída, use armazenamento compartilhado.
- Antes de uso real, faça revisão independente de segurança, privacidade/LGPD, acessibilidade com leitores de tela, backups, monitoramento, recuperação de conta, política de retenção, gestão de segredos e testes automatizados.
- A lista de origens permitidas está em `CORS_ORIGINS`. Ajuste-a para o domínio oficial na implantação.

## Referência de produto

O PDF `docs/VIVA_Carteira_Nacional_do_Doador_v2.pdf` descreve o VIVA+ como infraestrutura digital para identidade do doador, mobilização, reconhecimento cidadão e dados agregados para instituições. Passe Livre Solidário, benefícios acadêmicos, integrações governamentais e outras políticas são propostas conceituais, não benefícios atualmente garantidos pelo protótipo.
