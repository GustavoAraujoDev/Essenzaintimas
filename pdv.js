
"use strict";

/* =========================================================
   CONFIGURAÇÃO
   ========================================================= */



  const API_BASE = "https://essenzaintimasapi.vercel.app";

const ENDPOINTS = {
  produtos: `${API_BASE}/products`,
  vendas: `${API_BASE}/vendas`,
  venderProduto: (id) =>
    `${API_BASE}/products/${encodeURIComponent(id)}/sell`,
};

/* =========================================================
   ESTADO
   ========================================================= */

const state = {
  produtos: [],
  carrinho: [],
  processando: false,
};

const $ = (id) => document.getElementById(id);

const moeda = (valor) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(valor) || 0);

const centavos = (valor) =>
  Math.round((Number(valor) + Number.EPSILON) * 100);

const reais = (valorEmCentavos) => valorEmCentavos / 100;

function obterToken() {
  // Se seu login usa outra chave, altere TOKEN_KEY acima.
  return localStorage.getItem(TOKEN_KEY);
}


function obterHeaders(json = false) {
  const headers = {
    Accept: "application/json",
  };

  if (json) {
    headers["Content-Type"] = "application/json";
  }

  return headers;
}

async function requisicao(url, options = {}) {
  const response = await fetch(url, {
    ...options,

    // Envia cookies de autenticação automaticamente
    credentials: "include",

    headers: {
      ...obterHeaders(Boolean(options.body)),
      ...(options.headers || {}),
    },
  });

  const texto = await response.text();
  let data = null;

  if (texto) {
    try {
      data = JSON.parse(texto);
    } catch {
      data = { message: texto };
    }
  }

  if (!response.ok) {
    const mensagem =
      data?.message ||
      data?.error ||
      data?.mensagem ||
      `Erro HTTP ${response.status}`;

    const error = new Error(mensagem);

    error.status = response.status;
    error.response = data;

    throw error;
  }

  return data;
}

/* =====================================================
   TOAST NOTIFICATIONS | ESSENZA PDV
   Inicialização e configuração das notificações do sistema
   Animação, duração, barra de progresso e efeitos sonoros
===================================================== */

const toast = new Toasty({
  transition: "slideRightFade",
  duration: 3500,
  autoClose: true,
  progressBar: true,
  enableSounds: false
});

/* =========================================================
   PRODUTOS E VARIAÇÕES
   ========================================================= */


function idProduto(produto) {
  return String(produto?.id || produto?._id || "");
}
function nomeProduto(produto) {
  return String(
    produto?.nome ||
    produto?.name ||
    "Produto sem nome"
  ).trim();
}
function codigoSku(variante) {
  return String(
    variante?.sku ??
    variante?.code ??
    variante?.codigo ??
    variante?.name ??
    variante?.nome ??
    variante?._id ??
    variante?.id ??
    ""
  ).trim();
}
function categoriaProduto(produto) {
  return String(
    produto?.categoryId ||
    produto?.category ||
    produto?.categoria ||
    "SEM CATEGORIA"
  ).trim() || "SEM CATEGORIA";
}
function variantesProduto(produto) {
  return Array.isArray(produto?.skus)
    ? produto.skus
    : Array.isArray(produto?.variantes)
      ? produto.variantes
      : [];
}
function idSku(variante) {
  return String(variante?._id || variante?.id || "");
}
function nomeSku(variante) {
  return String(
    variante?.name ||
    variante?.nome ||
    "Variante"
  ).trim();
}
function precoSku(variante, produto = null) {
  const valor =
    variante?.price ??
    variante?.preco ??
    produto?.basePrice ??
    produto?.base_price ??
    produto?.preco ??
    produto?.price;
  const preco = Number(valor);
  return Number.isFinite(preco) && preco >= 0
    ? preco
    : 0;
}
function precoProduto(produto) {
  const variantes = variantesProduto(produto);
  // Prioriza o preço da primeira variante disponível.
  const varianteDisponivel = variantes.find(
    (variante) => estoqueSku(variante) > 0
  );
  if (varianteDisponivel) {
    return precoSku(varianteDisponivel, produto);
  }
  const valor =
    produto?.basePrice ??
    produto?.base_price ??
    produto?.preco ??
    produto?.price;
  const preco = Number(valor);
  return Number.isFinite(preco) && preco >= 0
    ? preco
    : 0;
}
function estoqueSku(variante) {
  const valor = Number(
    variante?.stock ?? variante?.estoque ?? 0
  );
  return Number.isFinite(valor) && valor > 0
    ? valor
    : 0;
}
function estoqueProduto(produto) {
  const valor = Number(
    produto?.stock ??
    produto?.estoque ??
    produto?.quantity ??
    0
  );
  return Number.isFinite(valor) && valor > 0
    ? valor
    : 0;
}

function produtoAtivo(produto) {
  const status = String(produto?.status || "ACTIVE").toUpperCase();

  return ![
    "INACTIVE",
    "INATIVO",
    "INATIVA",
    "INACTIVE",
    "DELETED",
    "EXCLUIDO",
  ].includes(status);
}

function produtoDisponivel(produto) {
  const variantes = variantesProduto(produto);

  if (variantes.length > 0) {
    return variantes.some((variante) => estoqueSku(variante) > 0);
  }

  return estoqueProduto(produto) > 0;
}

function categoriaProduto(produto) {
  return String(
    produto?.categoria ||
    produto?.category ||
    "Sem categoria"
  );
}

async function carregarProdutos() {
  $("productGrid").innerHTML =
    '<div class="empty-products">Carregando produtos...</div>';
  try {
    
    const resposta = await requisicao(ENDPOINTS.produtos);
   
    const lista = Array.isArray(resposta)
      ? resposta
      : resposta?.products ||
        resposta?.produtos ||
        resposta?.data ||
        [];
    if (!Array.isArray(lista)) {
      throw new Error("A API não retornou uma lista válida.");
    }
    
    // Diagnóstico temporário: mostra os campos do primeiro produto.
    if (lista.length > 0) {
      const p = lista[0];
      
    }
    state.produtos = lista.filter((produto) => {
      const ativo = produtoAtivo(produto);
      const disponivel = produtoDisponivel(produto);
      return ativo && disponivel;
    });
    renderizarCategorias();
    renderizarProdutos();
    mostrarAviso(
      `${state.produtos.length} produto(s) disponível(is).`,
      "success"
    );
  } catch (error) {
    alert(
      "ERRO AO CARREGAR PRODUTOS:\n" +
      (error?.message || String(error))
    );
    $("productGrid").innerHTML =
      '<div class="empty-products">Não foi possível carregar os produtos.</div>';
    mostrarAviso(
      error?.message || "Erro desconhecido.",
      "error"
    );
  }
}

/* =========================================================
   SEGURANÇA DE EXIBIÇÃO
   ========================================================= */

function escaparHTML(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (caractere) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[caractere]);
}

/* =========================================================
   CATÁLOGO
   ========================================================= */

function renderizarCategorias() {
  const select = $("categoryFilter");
  const categoriaAnterior = select.value;
  const categorias = [
    ...new Set(
      state.produtos.map(categoriaProduto)
    ),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
  select.innerHTML =
    '<option value="">Todas as categorias</option>';
  for (const categoria of categorias) {
    const option = document.createElement("option");
    option.value = categoria;
    option.textContent = categoria;
    select.appendChild(option);
  }
  if (categorias.includes(categoriaAnterior)) {
    select.value = categoriaAnterior;
  }
}


function obterImagemProduto(produto, variante = null) {
  if (!produto) return "";

  const imagensVariante = variante?.images;
  const imagensProduto = produto.images;

  const imagem =
    (Array.isArray(imagensVariante) ? imagensVariante[0] : imagensVariante) ||
    (Array.isArray(imagensProduto) ? imagensProduto[0] : imagensProduto) ||
    produto.imagem ||
    produto.imagemUrl ||
    produto.foto ||
    "";

  return typeof imagem === "string" ? imagem.trim() : "";
}



function renderizarProdutos() {
  const grid = $("productGrid");

  if (!grid) return;

  const busca = $("search").value
    .trim()
    .toLocaleLowerCase("pt-BR");

  const categoriaSelecionada = $("categoryFilter").value;

  const produtos = state.produtos.filter((produto) => {
    const correspondeNome = nomeProduto(produto)
      .toLocaleLowerCase("pt-BR")
      .includes(busca);

    const correspondeCategoria =
      !categoriaSelecionada ||
      categoriaProduto(produto) === categoriaSelecionada;

    return correspondeNome && correspondeCategoria;
  });

  if (!produtos.length) {
    grid.innerHTML = `
      <div class="col-span-full flex flex-col items-center py-12 text-center">
        <i class="fa-solid fa-box-open text-4xl text-[#C8A99A] mb-3"></i>
        <p class="text-sm text-gray-500">
          Nenhum produto encontrado.
        </p>
      </div>
    `;
    return;
  }

  grid.innerHTML = produtos.map((produto) => {
    const id = idProduto(produto);
    const nome = nomeProduto(produto);
    const categoria = categoriaProduto(produto);
    const imagem = obterImagemProduto(produto);

    const variantes = variantesProduto(produto);

    const estoque = variantes.length
      ? variantes.reduce(
          (total, variante) => total + estoqueSku(variante),
          0
        )
      : estoqueProduto(produto);

    const temVariantes = variantes.length > 0;

    const primeiraVarianteDisponivel = temVariantes
      ? variantes.find((variante) => estoqueSku(variante) > 0)
      : null;

    const precoExibido = primeiraVarianteDisponivel
      ? precoSku(primeiraVarianteDisponivel, produto)
      : precoProduto(produto);

    const opcoesSku = temVariantes
      ? `
        <select
          class="field sku-selector w-full"
          data-product-id="${escaparHTML(id)}"
          aria-label="Selecione o tamanho de ${escaparHTML(nome)}"
        >
          ${variantes.map((variante) => {
            const sku = idSku(variante);
            const disponivel = estoqueSku(variante) > 0;
            const preco = precoSku(variante, produto);

            return `
              <option
                value="${escaparHTML(sku)}"
                ${disponivel ? "" : "disabled"}
                ${
                  disponivel &&
                  primeiraVarianteDisponivel &&
                  sku === idSku(primeiraVarianteDisponivel)
                    ? "selected"
                    : ""
                }
              >
                ${escaparHTML(nomeSku(variante))}
                — ${moeda(preco)}
                ${disponivel
                  ? `(${estoqueSku(variante)} un.)`
                  : "(esgotado)"}
              </option>
            `;
          }).join("")}
        </select>
      `
      : "";

    return `
      <article
  class="product bg-white border border-[#E8DED5] rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:shadow-lg hover:-translate-y-1"
  data-product-id="${escaparHTML(id)}"
>
        <!-- FOTO -->
        <div class="relative w-full h-48 sm:h-56 bg-[#F8F5F2] flex items-center justify-center overflow-hidden">

          ${
            imagem
              ? `
                <img
                  src="${escaparHTML(imagem)}"
                  alt="${escaparHTML(nome)}"
                  loading="lazy"
                  class="w-full h-full object-contain p-3"
                  onerror="
                    this.style.display='none';
                    this.nextElementSibling.style.display='flex';
                  "
                >
              `
              : ""
          }

          <div
            class="w-full h-full items-center justify-center text-[#C8A99A] text-4xl"
            style="display:${imagem ? "none" : "flex"}"
          >
            <i class="fa-solid fa-image"></i>
          </div>

          <span class="absolute top-3 left-3 bg-white/90 backdrop-blur-sm text-[#9E7960] text-xs font-semibold px-3 py-1.5 rounded-full">
            ${escaparHTML(categoria)}
          </span>

        </div>

        <!-- INFORMAÇÕES -->
        <div class="p-4 flex flex-col flex-1">

          <h3 class="text-sm sm:text-base font-bold text-[#26211E] leading-snug line-clamp-2 min-h-10">
            ${escaparHTML(nome)}
          </h3>

          <div class="mt-3">
            <span class="text-xl font-bold text-[#26211E]">
              ${moeda(precoExibido)}
            </span>
          </div>

          <div class="mt-2 mb-4">
            <span class="inline-flex items-center gap-2 text-xs font-medium ${
              estoque <= 3
                ? "text-red-600"
                : "text-green-700"
            }">
              <i class="fa-solid fa-circle text-[7px]"></i>
              ${estoque} unidade(s) em estoque
            </span>
          </div>

          <div class="mt-auto space-y-3">

            ${opcoesSku}

            <button
              type="button"
              class="btn btn-primary btn-full add-product w-full"
              data-product-id="${escaparHTML(id)}"
              ${estoque <= 0 ? "disabled" : ""}
            >
              <i class="fa-solid fa-cart-plus mr-2"></i>
              Adicionar ao carrinho
            </button>

          </div>

        </div>

      </article>
    `;
  }).join("");
}


/* =========================================================
   CARRINHO
   ========================================================= */

function chaveCarrinho(productId, skuId) {
  return `${productId}::${skuId || "SEM_SKU"}`;
}


function adicionarProduto(produto, variante = null) {
  try {
    if (!produto) {
      mostrarAviso("Produto inválido.", "error");
      return;
    }

    const productId = idProduto(produto);

    if (!productId) {
      mostrarAviso(
        "O produto não possui um identificador válido.",
        "error"
      );
      return;
    }

    const sku = variante ? idSku(variante) : null;

    if (variante && !sku) {
      mostrarAviso(
        "A variação não possui um identificador válido.",
        "error"
      );
      return;
    }

    const estoque = variante
      ? estoqueSku(variante)
      : estoqueProduto(produto);

    const preco = variante
      ? precoSku(variante, produto)
      : precoProduto(produto);

    if (!Number.isFinite(estoque) || estoque <= 0) {
      mostrarAviso("Esta variação está sem estoque.", "error");
      return;
    }

    if (!Number.isFinite(preco) || preco < 0) {
      mostrarAviso("O produto possui um preço inválido.", "error");
      return;
    }

    const chave = chaveCarrinho(productId, sku);

    const imagem = obterImagemProduto(produto, variante);

    const existente = state.carrinho.find(
      (item) => item.chave === chave
    );

    if (existente) {
      if (existente.quantidade + 1 > estoque) {
        mostrarAviso(
          "Quantidade maior que o estoque disponível.",
          "error"
        );
        return;
      }

      existente.quantidade += 1;
      existente.estoqueDisponivel = estoque;

      // Recupera a imagem caso o item antigo não tenha.
      existente.imagem = existente.imagem || imagem;

    } else {
      const novoItem = {
        chave,
        productId,
        skuId: sku,
        sku: variante ? codigoSku(variante) : null,

        nome: nomeProduto(produto),
        categoria: categoriaProduto(produto),
        nomeVariante: variante ? nomeSku(variante) : null,

        // IMAGEM DO PRODUTO
        imagem,

        precoUnitario: preco,
        quantidade: 1,
        estoqueDisponivel: estoque,
      };

      state.carrinho.push(novoItem);
    }

    renderizarCarrinho();

  } catch (error) {
    console.error(
      "[PDV] Erro ao adicionar produto:",
      error
    );

    mostrarAviso(
      "Não foi possível adicionar o produto.",
      "error"
    );
  }
}


function alterarQuantidade(chave, variacao) {
  const item = state.carrinho.find((i) => i.chave === chave);
  if (!item) return;

  const novaQuantidade = item.quantidade + variacao;

  if (novaQuantidade <= 0) {
    state.carrinho = state.carrinho.filter((i) => i.chave !== chave);
  } else if (novaQuantidade > item.estoqueDisponivel) {
    mostrarAviso("Quantidade maior que o estoque disponível.", "error");
    return;
  } else {
    item.quantidade = novaQuantidade;
  }

  renderizarCarrinho();
}

function subtotalCentavos() {
  return state.carrinho.reduce(
    (soma, item) =>
      soma + centavos(item.precoUnitario) * item.quantidade,
    0
  );
}

function valorCampoCentavos(id) {
  const valor = Number($(id).value || 0);

  if (!Number.isFinite(valor) || valor < 0) {
    return NaN;
  }

  return centavos(valor);
}

function calcularTotalCentavos() {
  const subtotal = subtotalCentavos();
  const desconto = valorCampoCentavos("discount");
  const acrescimo = valorCampoCentavos("addition");

  if (!Number.isFinite(desconto) || !Number.isFinite(acrescimo)) {
    return NaN;
  }

  if (desconto > subtotal) {
    return NaN;
  }

  return subtotal - desconto + acrescimo;
}



function renderizarCarrinho() {
  const container = $("cartItems");

  if (!container) return;

  if (!state.carrinho.length) {
    container.innerHTML = `
      <div class="flex flex-col items-center justify-center py-12 text-center">
        <div class="w-16 h-16 rounded-2xl bg-[#F8F5F2] flex items-center justify-center mb-4">
          <i class="fa-solid fa-cart-shopping text-2xl text-[#9E7960]"></i>
        </div>

        <h3 class="text-base font-bold text-[#26211E]">
          Seu carrinho está vazio
        </h3>

        <p class="text-sm text-gray-500 mt-2">
          Adicione produtos para começar seu pedido.
        </p>
      </div>
    `;
  } else {
    container.innerHTML = state.carrinho.map((item) => {

      // Recupera o produto original
      const produtoOriginal = state.produtos.find(
        (produto) => idProduto(produto) === item.productId
      );

      // Recupera a imagem
      const imagem =
        item.imagem ||
        obterImagemProduto(produtoOriginal);

      const chave = escaparHTML(item.chave);
      const nome = escaparHTML(item.nome);

      const quantidade = Number(item.quantidade);
      const preco = Number(item.precoUnitario);

      return `
        <article
          class="flex gap-3 sm:gap-4 p-3 mb-3 bg-white border border-[#E8DED5] rounded-2xl shadow-sm"
          data-cart-item="${chave}"
        >

          <!-- IMAGEM -->
          <div class="w-24 h-28 sm:w-28 sm:h-32 shrink-0 rounded-xl overflow-hidden bg-[#F8F5F2] border border-[#E8DED5]">

            ${
              imagem
                ? `
                  <img
                    src="${escaparHTML(imagem)}"
                    alt="${nome}"
                    loading="lazy"
                    class="w-full h-full object-contain p-1"
                    onerror="
                      this.style.display='none';
                      this.nextElementSibling.style.display='flex';
                    "
                  >
                `
                : ""
            }

            <div
              class="w-full h-full items-center justify-center text-[#C8A99A] text-3xl"
              style="display:${imagem ? "none" : "flex"}"
            >
              <i class="fa-solid fa-image"></i>
            </div>

          </div>

          <!-- DETALHES -->
          <div class="flex-1 min-w-0 flex flex-col justify-between gap-3">

            <div>

              <h3 class="text-sm sm:text-base font-bold text-[#26211E] leading-snug">
                ${nome}
              </h3>

              ${
                item.nomeVariante
                  ? `
                    <span class="inline-block mt-2 px-2 py-1 rounded-md bg-[#F8F5F2] text-xs font-semibold text-[#9E7960]">
                      ${escaparHTML(item.nomeVariante)}
                    </span>
                  `
                  : ""
              }

              <p class="text-xs text-gray-500 mt-2">
                ${moeda(preco)} por unidade
              </p>

            </div>

            <!-- QUANTIDADE E TOTAL -->
            <div class="flex items-center justify-between gap-2 flex-wrap">

              <div class="flex items-center gap-2 bg-[#F8F5F2] rounded-xl p-1">

                <button
                  type="button"
                  data-action="minus"
                  data-key="${chave}"
                  aria-label="Diminuir quantidade"
                  ${quantidade <= 1 ? "disabled" : ""}
                  class="w-8 h-8 rounded-lg flex items-center justify-center text-[#26211E] hover:bg-[#E8DED5] disabled:opacity-30"
                >
                  <i class="fa-solid fa-minus text-xs"></i>
                </button>

                <strong class="text-sm text-[#26211E] min-w-5 text-center">
                  ${quantidade}
                </strong>

                <button
                  type="button"
                  data-action="plus"
                  data-key="${chave}"
                  aria-label="Aumentar quantidade"
                  class="w-8 h-8 rounded-lg flex items-center justify-center text-[#26211E] hover:bg-[#E8DED5]"
                >
                  <i class="fa-solid fa-plus text-xs"></i>
                </button>

              </div>

              <div class="flex items-center gap-2">

                <strong class="text-sm sm:text-base font-bold text-[#26211E]">
                  ${moeda(preco * quantidade)}
                </strong>

                <button
                  type="button"
                  data-action="remove"
                  data-key="${chave}"
                  aria-label="Remover produto"
                  class="w-8 h-8 rounded-lg flex items-center justify-center text-[#A16C60] hover:bg-red-50 hover:text-red-600"
                >
                  <i class="fa-regular fa-trash-can"></i>
                </button>

              </div>

            </div>

          </div>

        </article>
      `;
    }).join("");
  }

  // QUANTIDADE TOTAL
  const quantidade = state.carrinho.reduce(
    (soma, item) => soma + Number(item.quantidade || 0),
    0
  );

  $("cartCount").textContent = quantidade;

  // SUBTOTAL
  $("subtotal").textContent = moeda(
    reais(subtotalCentavos())
  );

  // TOTAL
  const total = calcularTotalCentavos();

  $("total").textContent = Number.isFinite(total)
    ? moeda(reais(total))
    : "Valor inválido";

  // TROCO
  atualizarTroco();
}


/* =========================================================
   PAGAMENTO
   ========================================================= */

function atualizarTroco() {
  const dinheiro = $("paymentMethod").value === "DINHEIRO";
  const recebidoLabel = $("cashReceivedLabel");
  const trocoLine = $("changeLine");

  recebidoLabel.hidden = !dinheiro;
  trocoLine.hidden = !dinheiro;

  if (!dinheiro) {
    $("change").textContent = moeda(0);
    return;
  }

  const recebido = Number($("cashReceived").value || 0);
  const total = calcularTotalCentavos();
  const recebidoCentavos = centavos(recebido);

  if (
    Number.isFinite(total) &&
    Number.isFinite(recebidoCentavos) &&
    recebidoCentavos >= total
  ) {
    $("change").textContent = moeda(
      reais(recebidoCentavos - total)
    );
  } else {
    $("change").textContent = "—";
  }
}

function validarVenda() {
  if (!state.carrinho.length) {
    throw new Error("Adicione pelo menos um produto.");
  }

  const subtotal = subtotalCentavos();
  const desconto = valorCampoCentavos("discount");
  const acrescimo = valorCampoCentavos("addition");
  const total = calcularTotalCentavos();

  if (
    !Number.isFinite(desconto) ||
    !Number.isFinite(acrescimo) ||
    !Number.isFinite(total) ||
    desconto < 0 ||
    acrescimo < 0 ||
    desconto > subtotal ||
    total < 0
  ) {
    throw new Error("Confira o desconto, o acréscimo e o total.");
  }

  if (total === 0) {
    throw new Error("O total da venda deve ser maior que zero.");
  }

  const metodo = $("paymentMethod").value;

  if (metodo === "DINHEIRO") {
    const recebido = Number($("cashReceived").value || 0);

    if (!Number.isFinite(recebido) || centavos(recebido) < total) {
      throw new Error("O valor recebido é insuficiente.");
    }
  }

  return {
    subtotal: reais(subtotal),
    desconto: reais(desconto),
    acrescimo: reais(acrescimo),
    total: reais(total),
    metodo,
  };
}

/* =========================================================
   FINALIZAÇÃO
   ========================================================= */

/*
 * IMPORTANTE:
 * Esta implementação chama a rota de baixa para cada item e,
 * depois, registra a venda em POST /vendas.
 *
 * Isso NÃO é uma operação atômica. Se um item for baixado e a
 * próxima chamada falhar, o estoque poderá ficar parcialmente
 * atualizado. Para produção, prefira um endpoint backend que
 * coordene todas as baixas e a gravação da venda numa transação.
 *
 * O endpoint POST /vendas deve apenas registrar a venda neste
 * fluxo, sem descontar novamente o estoque.
 */

async function baixarEstoqueDoItem(item) {
  const body = {
    quantity: item.quantidade,
  };

  if (item.skuId) {
    body.skuId = item.skuId;
  }

  return requisicao(ENDPOINTS.venderProduto(item.productId), {
    method: "POST",
    body: JSON.stringify(body),
  });
}


async function registrarVenda(dados, itens) {

  const body = {
    caixaId: null,
    cliente: {
      nome: $("customerName").value.trim() || null,
      telefone: $("customerPhone").value.trim() || null,
    },
    itens: itens.map((item) => ({
      productId: item.productId,
      skuId: item.skuId,
      sku: item.sku,
      quantidade: item.quantidade,
      preco: item.preco,
      precoUnitario: item.precoUnitario
    })),
    desconto: dados.desconto,
    acrescimo: dados.acrescimo,
    pagamentos: [{
      metodo: dados.metodo,
      valor: dados.total,
      parcelas: 1,
    }],
    observacoes: $("observations").value.trim() || null,
    origem: "PDV",
  };
   
  try {
    const resposta = await requisicao(ENDPOINTS.vendas, {
      method: "POST",
      body: JSON.stringify(body),
    });

    return resposta;
  } catch (error) {
    throw error;
  }
}

async function finalizarVenda() {
  if (state.processando) return;

  let dados;

  try {
    dados = validarVenda();
    obterHeaders(true);
  } catch (error) {
    mostrarAviso(error.message, "error");
    return;
  }

  const confirmacao = window.confirm(
    `Confirmar venda de ${moeda(dados.total)}?\n\n` +
    `Pagamento: ${dados.metodo.replaceAll("_", " ")}`
  );

  if (!confirmacao) return;

  state.processando = true;
  $("finishSale").disabled = true;
  $("finishSale").textContent = "Processando venda...";

  const itens = state.carrinho.map((item) => ({ ...item }));

  try {
    await carregarProdutosSilencioso();

    for (const item of itens) {
      const produtoAtual = state.produtos.find(
        (produto) => idProduto(produto) === String(item.productId)
      );

      if (!produtoAtual) {
        throw new Error(
          `Produto não encontrado no catálogo: ${item.nome} (${item.productId})`
        );
      }

      const varianteAtual = item.skuId
        ? variantesProduto(produtoAtual).find(
            (variante) => idSku(variante) === String(item.skuId)
          )
        : null;

      if (item.skuId && !varianteAtual) {
        throw new Error(
          `Variação não encontrada: ${item.nome}, SKU ${item.skuId}`
        );
      }

      const estoqueAtual = varianteAtual
        ? estoqueSku(varianteAtual)
        : estoqueProduto(produtoAtual);

      if (estoqueAtual < item.quantidade) {
        throw new Error(
          `Estoque insuficiente para "${item.nome}". Disponível: ${estoqueAtual}.`
        );
      }
    }

    for (const item of itens) {
      await baixarEstoqueDoItem(item);
    }

    const venda = await registrarVenda(dados, itens);

    state.carrinho = [];
    $("discount").value = "0";
    $("addition").value = "0";
    $("cashReceived").value = "";
    $("customerName").value = "";
    $("customerPhone").value = "";
    $("observations").value = "";

    renderizarCarrinho();
    await carregarProdutos();

    const codigo =
      venda?.id ||
      venda?.venda?.id ||
      venda?._id ||
      "Venda registrada";

    mostrarAviso(
      `Venda concluída. Referência: ${codigo}`,
      "success"
    );
  } catch (error) {
    mostrarAviso(
      `Não foi possível concluir a venda: ${error.message}. Confira o estoque e o histórico antes de tentar novamente.`,
      "error"
    );

    try {
      await carregarProdutosSilencioso();
      renderizarProdutos();
    } catch (reloadError) {
      alert(
        "[DEBUG — ERRO AO RECARREGAR]\n\n" +
        reloadError.message
      );
    }
  } finally {
    state.processando = false;
    $("finishSale").disabled = false;
    $("finishSale").textContent = "Finalizar venda";
  }
}

async function carregarProdutosSilencioso() {
  const resposta = await requisicao(ENDPOINTS.produtos);

  const lista = Array.isArray(resposta)
    ? resposta
    : resposta?.products ||
      resposta?.produtos ||
      resposta?.data ||
      [];

  if (!Array.isArray(lista)) {
    throw new Error("Resposta de produtos inválida.");
  }

  state.produtos = lista.filter(
    (produto) => produtoAtivo(produto) && produtoDisponivel(produto)
  );
}

/* =========================================================
   MENSAGENS E EVENTOS
   ========================================================= */

function mostrarAviso(mensagem, tipo = "info") {
  const metodos = {
    success: "success",
    warning: "warning",
    error: "error",
    info: "info"
  };

  const metodo = metodos[tipo] || "info";

  toast[metodo](mensagem);
}

function configurarEventos() {
  $("search").addEventListener("input", renderizarProdutos);
  $("categoryFilter").addEventListener("change", renderizarProdutos);

  $("reloadProducts").addEventListener("click", carregarProdutos);

  $("discount").addEventListener("input", renderizarCarrinho);
  $("addition").addEventListener("input", renderizarCarrinho);
  $("cashReceived").addEventListener("input", atualizarTroco);

  $("paymentMethod").addEventListener("change", atualizarTroco);

 $("productGrid").addEventListener("click", (event) => {
  const botao = event.target.closest(".add-product");
  if (!botao) return;
  // O catálogo usa data-product-id, não data-product-index.
  const productId = String(
    botao.dataset.productId || ""
  ).trim();
  const produto = state.produtos.find(
    (item) => idProduto(item) === productId
  );
  if (!produto) {
    console.error("[PDV] Produto não encontrado", {
      productId,
      idsDisponiveis: state.produtos.map(idProduto),
    });
    mostrarAviso(
      "Produto não encontrado. Atualize o catálogo.",
      "error"
    );
    return;
  }
  const card = botao.closest(".product");
  const seletor = card?.querySelector(".sku-selector");
  let variante = null;
  if (seletor) {
    const skuIdSelecionado = String(seletor.value || "");
    variante = variantesProduto(produto).find(
      (v) => idSku(v) === skuIdSelecionado
    );
    if (!variante) {
      console.error("[PDV] Variação não encontrada", {
        productId,
        skuIdSelecionado,
        skus: variantesProduto(produto).map(idSku),
      });
      mostrarAviso(
        "Variação não encontrada. Atualize o catálogo.",
        "error"
      );
      return;
    }
    if (estoqueSku(variante) <= 0) {
      mostrarAviso(
        "Selecione uma variação com estoque.",
        "error"
      );
      return;
    }
  }
    adicionarProduto(produto, variante);
    mostrarAviso("Produto adicionado ao carrinho.", "success");
  });

  $("cartItems").addEventListener("click", (event) => {
    const botao = event.target.closest("[data-action]");
    if (!botao) return;

    const { action, key } = botao.dataset;

    if (action === "plus") alterarQuantidade(key, 1);
    if (action === "minus") alterarQuantidade(key, -1);

    if (action === "remove") {
      state.carrinho = state.carrinho.filter(
        (item) => item.chave !== key
      );

      renderizarCarrinho();
    }
  });

  $("clearCart").addEventListener("click", () => {
    if (state.processando) return;

    if (
      state.carrinho.length &&
      !window.confirm("Deseja limpar o carrinho?")
    ) {
      return;
    }

    state.carrinho = [];
    renderizarCarrinho();
    mostrarAviso("Carrinho limpo.", "info");
  });

  $("finishSale").addEventListener("click", finalizarVenda);
}

/* =========================================================
   INICIALIZAÇÃO
   ========================================================= */


document.addEventListener("DOMContentLoaded", async () => {
  
  try {
    
    configurarEventos();
    renderizarCarrinho();
    
    obterHeaders();
    
    await carregarProdutos();
    
  } catch (error) {
   
    $("productGrid").innerHTML =
      '<div class="empty-products">Erro ao iniciar o PDV.</div>';
  }
});
