# 🏠 Angelo Imóveis — Scraper API para Gptmaker

API intermediária que faz scraping do site **angeloimoveisperuibe.com.br** e expõe endpoints para o agente SDR no WhatsApp (Gptmaker).

---

## 📦 Instalação

```bash
npm install
npm start
```

A API roda na porta `3000` por padrão.

---

## 🌐 Deploy recomendado (grátis)

Use o **Railway** ou **Render** para hospedar:

1. Crie conta em [railway.app](https://railway.app)
2. Novo projeto → Deploy from GitHub (suba este código)
3. A URL pública gerada (ex: `https://angelo-api.up.railway.app`) será o seu **Webhook Base URL**

---

## 📡 Endpoints

### `GET /ping`
Health check — confirma que a API está online.

---

### `GET /imoveis?tipo=venda&pagina=1`
Lista imóveis disponíveis.

| Parâmetro | Valores | Padrão |
|-----------|---------|--------|
| `tipo` | `venda` ou `locacao` | `venda` |
| `pagina` | número | `1` |

**Resposta:**
```json
{
  "sucesso": true,
  "tipo": "Venda",
  "total_encontrado": 12,
  "imoveis": [
    {
      "titulo": "Casa 3 dormitórios Jardim São Luiz",
      "preco": "R$ 600.000,00",
      "endereco": "Peruíbe/SP",
      "quartos": "3",
      "area": "220 m²",
      "link": "https://www.angeloimoveisperuibe.com.br/imovel/..."
    }
  ]
}
```

---

### `POST /imovel`
Retorna detalhes completos de um imóvel específico.

**Body:**
```json
{ "url": "https://www.angeloimoveisperuibe.com.br/imovel/casa-peruibe-3-quartos-220-m/CA0609-AN3E" }
```

**Resposta:**
```json
{
  "sucesso": true,
  "codigo": "CA0609-AN3E",
  "titulo": "Casa com 3 dormitórios à venda",
  "preco": "R$ 600.000,00",
  "endereco": "Jardim São Luiz, Peruíbe/SP",
  "descricao": "Residencial fechado com portaria...",
  "caracteristicas": {
    "dormitórios": "3",
    "suítes": "1",
    "vagas": "3",
    "área": "220 m²"
  },
  "imagens": ["https://...foto1.jpg"]
}
```

---

### `POST /buscar`
Busca imóveis por critérios — **endpoint principal para o agente**.

**Body:**
```json
{
  "tipo": "venda",
  "quartos": 3,
  "bairro": "centro",
  "preco_max": 500000,
  "preco_min": 200000
}
```

**Resposta inclui `mensagem_whatsapp`** pronta para enviar ao lead:
```json
{
  "sucesso": true,
  "total": 4,
  "mensagem_whatsapp": "Encontrei 4 imóvel(is) para venda:\n\n1. Casa 3 dorm...\n💰 R$ 450.000\n🔗 https://...",
  "imoveis": [...]
}
```

---

## 🤖 Configuração no Gptmaker

### Passo 1 — Adicionar HTTP Request no fluxo do agente

No Gptmaker, crie uma ação do tipo **"HTTP Request / Webhook"** com:

```
Método: POST
URL: https://SUA-API.up.railway.app/buscar
Headers: Content-Type: application/json
Body (dinâmico):
{
  "tipo": "{{tipo_negocio}}",
  "quartos": {{quartos}},
  "bairro": "{{bairro}}",
  "preco_max": {{preco_maximo}}
}
```

### Passo 2 — Variáveis que o agente coleta do lead

Configure o agente para extrair do lead:
- `tipo_negocio` → "venda" ou "locacao"
- `quartos` → número de dormitórios desejado
- `bairro` → bairro de interesse
- `preco_maximo` → orçamento máximo

### Passo 3 — Usar a resposta no agente

Na resposta do webhook, use a variável:
```
{{mensagem_whatsapp}}
```
Esta variável já vem formatada com emojis e links, pronta para enviar ao lead.

---

### Exemplo de fluxo no Gptmaker

```
[Lead diz o que quer]
        ↓
[Agente extrai: tipo, quartos, bairro, orçamento]
        ↓
[HTTP Request → POST /buscar]
        ↓
[Agente envia {{mensagem_whatsapp}} ao lead]
        ↓
[Lead pede detalhes de um imóvel]
        ↓
[HTTP Request → POST /imovel com a URL]
        ↓
[Agente envia detalhes completos]
```

---

## ⚠️ Observações

- O scraping depende da estrutura HTML do site. Se o site mudar layout, os seletores no `index.js` precisam ser atualizados.
- Respeite os termos de uso do site. Este middleware é para uso interno da própria imobiliária.
- Para produção, adicione uma chave de API simples no header para proteger seus endpoints:
  ```
  Authorization: Bearer SEU_TOKEN_SECRETO
  ```
