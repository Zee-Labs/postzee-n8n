# n8n-nodes-postzee

Este é um nó comunitário do n8n que permite usar o [Postzee](https://postzee.app) em seus workflows do n8n.

Postzee é uma plataforma poderosa de agendamento e automação de mídias sociais que permite gerenciar suas contas de redes sociais de forma eficiente.

[n8n](https://n8n.io/) é uma plataforma de automação de workflows [fair-code licensed](https://docs.n8n.io/reference/license/).

## Instalação

Siga o [guia de instalação](https://docs.n8n.io/integrations/community-nodes/installation/) na documentação de nós comunitários do n8n.

### Instalação Rápida

1. Vá em **Settings** (Configurações) na sua instância n8n
2. Clique em **Community Nodes** (Nós Comunitários)
3. Clique em **Install** (Instalar)
4. Digite `n8n-nodes-postzee` no campo npm Package Name
5. Clique em **Install** (Instalar)

### Instalação Manual (sem Docker)

Vá para o diretório de instalação do n8n (geralmente `~/.n8n`):

```bash
cd ~/.n8n/custom
npm install n8n-nodes-postzee
```

### Instalação com Docker

Crie uma pasta para nós customizados e instale o pacote:

```bash
mkdir -p ~/n8n-custom-nodes
cd ~/n8n-custom-nodes
npm init -y
npm install n8n-nodes-postzee
```

Depois monte a pasta ao executar o n8n:

```bash
docker run -it --rm \
  --name n8n \
  -p 5678:5678 \
  -e N8N_CUSTOM_EXTENSIONS="~/n8n-custom-nodes" \
  -v ~/.n8n:/home/node/.n8n \
  n8nio/n8n
```

## Operações

O nó Postzee suporta as seguintes operações:

- **Create Post** - Agendar posts para suas contas de redes sociais
- **Delete Post** - Deletar um post agendado ou publicado
- **Get Channels** - Obter lista de canais de redes sociais conectados
- **Get Posts** - Obter uma lista de seus posts agendados/publicados
- **Upload File** - Fazer upload de arquivos de mídia para usar em seus posts

## Credenciais

Você precisa obter uma chave de API da sua conta Postzee:

1. Faça login na sua [conta Postzee](https://platform.postzee.app)
2. Vá em Settings → API Keys (Configurações → Chaves de API)
3. Gere uma nova chave de API
4. Copie e cole na configuração de credenciais do n8n

## Compatibilidade

- Requer n8n versão 0.199.0 ou superior
- Node.js 20.15 ou superior

## Recursos

* [Documentação de nós comunitários do n8n](https://docs.n8n.io/integrations/community-nodes/)
* [Documentação da API Postzee](https://docs.postzee.app/api)
* [Site Postzee](https://postzee.app)

## Suporte

Para problemas ou dúvidas:
- Crie uma issue neste repositório
- Entre em contato com o suporte Postzee em contato@postzee.app
- Visite nossa documentação em https://docs.postzee.app

## Licença

[MIT](LICENSE.md)
