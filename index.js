// ============================================================
// Angelo Imóveis Peruíbe — Scraper API (Middleware)
// Para uso com Gptmaker via Webhook/HTTP Request
// Stack: Node.js + Express + Cheerio + Axios
// ============================================================

const express = require("express");
const axios = require("axios");
const cheerio = require("cheerio");

const app = express();
app.use(express.json());

const BASE_URL = "https://www.angeloimoveisperuibe.com.br";

// Helper: faz GET com headers de browser para evitar bloqueio
async function fetchPage(url) {
  const { data } = await axios.get(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "pt-BR,pt;q=0.9",
    },
    timeout: 15000,
  });
  return cheerio.load(data);
}

// ─────────────────────────────────────────────
// ENDPOINT 1: Listar imóveis disponíveis
// GET /imoveis?tipo=venda|locacao&pagina=1
// ─────────────────────────────────────────────
app.get("/imoveis", async (req, res) => {
  try {
    const tipo = req.query.tipo === "locacao" ? "para-alugar" : "a-venda";
    const pagina = req.query.pagina || 1;
    const url = `${BASE_URL}/imoveis/${tipo}?pagina=${pagina}`;

    const $ = await fetchPage(url);
    const imoveis = [];

    // Seleciona os cards de imóveis da listagem
    $(".property-item, .imovel-item, article.listing, .card-imovel, [class*='imovel']").each((_, el) => {
      const titulo = $(el).find("h2, h3, .title, .titulo").first().text().trim();
      const preco = $(el).find(".price, .preco, [class*='preco'], [class*='price']").first().text().trim();
      const endereco = $(el).find(".address, .endereco, [class*='endereco']").first().text().trim();
      const link = $(el).find("a").first().attr("href");
      const img = $(el).find("img").first().attr("src");
      const area = $(el).find("[class*='area'], [class*='m2']").first().text().trim();
      const quartos = $(el).find("[class*='quarto'], [class*='dorm']").first().text().trim();
      const vagas = $(el).find("[class*='vaga'], [class*='garagem']").first().text().trim();

      if (titulo || preco) {
        imoveis.push({
          titulo: titulo || "Sem título",
          preco: preco || "Consulte",
          endereco: endereco || "",
          area: area || "",
          quartos: quartos || "",
          vagas: vagas || "",
          link: link ? (link.startsWith("http") ? link : BASE_URL + link) : "",
          imagem: img ? (img.startsWith("http") ? img : BASE_URL + img) : "",
        });
      }
    });

    // Fallback: scraping genérico se seletores específicos não encontrarem
    if (imoveis.length === 0) {
      $("a[href*='/imovel/']").each((_, el) => {
        const href = $(el).attr("href");
        const texto = $(el).text().trim();
        if (href && texto.length > 5) {
          imoveis.push({
            titulo: texto.substring(0, 80),
            link: href.startsWith("http") ? href : BASE_URL + href,
          });
        }
      });
    }

    res.json({
      sucesso: true,
      tipo: tipo === "a-venda" ? "Venda" : "Locação",
      pagina: Number(pagina),
      total_encontrado: imoveis.length,
      imoveis,
    });
  } catch (error) {
    res.status(500).json({ sucesso: false, erro: error.message });
  }
});

// ─────────────────────────────────────────────
// ENDPOINT 2: Detalhes de um imóvel específico
// POST /imovel  { "url": "https://..." }
// ou
// GET  /imovel?url=https://...
// ─────────────────────────────────────────────
app.all("/imovel", async (req, res) => {
  try {
    const imovelUrl = req.body?.url || req.query?.url;

    if (!imovelUrl) {
      return res.status(400).json({ sucesso: false, erro: "Informe o parâmetro 'url' do imóvel." });
    }

    const fullUrl = imovelUrl.startsWith("http") ? imovelUrl : BASE_URL + imovelUrl;
    const $ = await fetchPage(fullUrl);

    // Extração de dados detalhados
    const titulo = $("h1").first().text().trim();
    const preco = $("[class*='price'], [class*='preco'], .valor").first().text().trim();
    const descricao = $("[class*='descri'], .description, .desc, article p").first().text().trim();
    const endereco = $("[class*='enderec'], [class*='address'], .localizacao").first().text().trim();

    // Características (área, quartos, banheiros, vagas...)
    const caracteristicas = {};
    $("[class*='feature'], [class*='caracteristica'], [class*='detalhe'], li").each((_, el) => {
      const texto = $(el).text().trim();
      if (texto.match(/m²|quartos?|dormit|suíte|banheiro|vaga|garagem|sala|cozinha/i)) {
        const chave = texto.split(/[:\n]/)[0].trim().toLowerCase().replace(/\s+/g, "_");
        const valor = texto.replace(chave, "").replace(":", "").trim();
        if (chave && valor) caracteristicas[chave] = valor;
      }
    });

    // Imagens
    const imagens = [];
    $("img[src*='imovel'], img[src*='foto'], .gallery img, .slider img, [class*='galeria'] img").each((_, el) => {
      const src = $(el).attr("src") || $(el).attr("data-src");
      if (src) imagens.push(src.startsWith("http") ? src : BASE_URL + src);
    });

    // Código/referência do imóvel
    const codigo = fullUrl.match(/\/([A-Z0-9\-]+)$/)?.[1] || "";

    res.json({
      sucesso: true,
      codigo,
      titulo,
      preco,
      endereco,
      descricao: descricao.substring(0, 800),
      caracteristicas,
      imagens: [...new Set(imagens)].slice(0, 6),
      url: fullUrl,
    });
  } catch (error) {
    res.status(500).json({ sucesso: false, erro: error.message });
  }
});

// ─────────────────────────────────────────────
// ENDPOINT 3: Busca por critérios (para o agente)
// POST /buscar
// Body: { "tipo": "venda", "quartos": 3, "bairro": "centro", "preco_max": 500000 }
// ─────────────────────────────────────────────
app.post("/buscar", async (req, res) => {
  try {
    const { tipo = "venda", quartos, bairro, preco_max, preco_min } = req.body;

    const tipoPath = tipo === "locacao" ? "para-alugar" : "a-venda";
    let url = `${BASE_URL}/imoveis/${tipoPath}`;

    // Monta query string com filtros (adaptar conforme estrutura do site)
    const params = new URLSearchParams();
    if (quartos) params.append("quartos", quartos);
    if (bairro) params.append("bairro", bairro);
    if (preco_max) params.append("preco_ate", preco_max);
    if (preco_min) params.append("preco_de", preco_min);

    if (params.toString()) url += `?${params.toString()}`;

    const $ = await fetchPage(url);
    const imoveis = [];

    $("a[href*='/imovel/']").each((_, el) => {
      const href = $(el).attr("href");
      const card = $(el).closest("[class*='item'], [class*='card'], article, li");
      const titulo = card.find("h2, h3, .title").first().text().trim() || $(el).text().trim();
      const preco = card.find("[class*='preco'], [class*='price']").first().text().trim();
      const info = card.find("[class*='info'], [class*='detalhe']").text().trim();

      if (href && !imoveis.find((i) => i.link === href)) {
        imoveis.push({
          titulo: titulo.substring(0, 80),
          preco: preco || "Consulte",
          info: info.substring(0, 100),
          link: href.startsWith("http") ? href : BASE_URL + href,
        });
      }
    });

    // Formata resposta amigável para o agente de WhatsApp
    let mensagem = "";
    if (imoveis.length === 0) {
      mensagem = "Não encontrei imóveis com esses critérios no momento.";
    } else {
      mensagem = `Encontrei ${imoveis.length} imóvel(is) para ${tipo}:\n\n`;
      imoveis.slice(0, 5).forEach((im, i) => {
        mensagem += `${i + 1}. ${im.titulo}\n💰 ${im.preco}\n🔗 ${im.link}\n\n`;
      });
    }

    res.json({
      sucesso: true,
      total: imoveis.length,
      mensagem_whatsapp: mensagem,
      imoveis: imoveis.slice(0, 10),
    });
  } catch (error) {
    res.status(500).json({ sucesso: false, erro: error.message });
  }
});

// ─────────────────────────────────────────────
// ENDPOINT 4: Health check
// GET /ping
// ─────────────────────────────────────────────
app.get("/ping", (_, res) => {
  res.json({ status: "ok", servico: "Angelo Imóveis Scraper API", timestamp: new Date().toISOString() });
});

// Inicia servidor
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Angelo Imóveis Scraper API rodando na porta ${PORT}`);
});
