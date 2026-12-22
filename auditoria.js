
"use strict";

// ==========================================
// CONFIGURAÇÃO
// ==========================================

const API_URL = "https://essenzaintimasapi.onrender.com";

const AUDIT_ENDPOINT = `${API_URL}/products/audit/logs`;

const LIMIT = 20;

let pagina = 1;
let totalPaginas = 1;
let registros = [];

// ==========================================
// ELEMENTOS
// ==========================================

const container = document.getElementById("auditContainer");
const tabela = document.getElementById("tabelaAuditoria");
const mensagem = document.getElementById("mensagem");

const busca = document.getElementById("busca");
const filtroStatus = document.getElementById("filtroStatus");
const filtroEntidade = document.getElementById("filtroEntidade");

const btnAtualizar = document.getElementById("btnAtualizar");
const btnAnterior = document.getElementById("btnAnterior");
const btnProximo = document.getElementById("btnProximo");

const modal = document.getElementById("modalDetalhes");
const conteudoDetalhes = document.getElementById("conteudoDetalhes");

// ==========================================
// UTILITÁRIOS
// ==========================================

function formatarData(data) {

  if (!data) return "Não informado";

  const date = new Date(data);

  if (Number.isNaN(date.getTime())) {
    return "Data inválida";
  }

  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

function textoSeguro(valor) {
  return valor === null || valor === undefined || valor === ""
    ? "Não informado"
    : String(valor);
}

function mostrarMensagem(texto, tipo = "info") {

  mensagem.textContent = texto;

  mensagem.className = `message ${tipo}`;
}

function esconderMensagem() {

  mensagem.textContent = "";
  mensagem.className = "message";
}

function normalizar(valor) {

  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function obterNomeEvento(evento) {

  const nomes = {
    ProductCreatedEvent: "Produto cadastrado",
    ProductUpdatedEvent: "Produto editado",
    ProductDeletedEvent: "Produto excluído",

    UserCreatedEvent: "Usuário cadastrado",
    UserUpdatedEvent: "Usuário editado",
    UserDeletedEvent: "Usuário excluído",

    OrderCreatedEvent: "Pedido criado",
    OrderUpdatedEvent: "Pedido atualizado",
    OrderDeletedEvent: "Pedido excluído",

    CompanyUpdatedEvent: "Empresa atualizada",
    RoleUpdatedEvent: "Permissão alterada"
  };

  return nomes[evento] || textoSeguro(evento);
}

function obterStatus(status) {

  const valor = String(status || "").toUpperCase();

  if (valor === "SUCCESS") {
    return {
      texto: "Sucesso",
      classe: "success"
    };
  }

  if (["FAILED", "FAILURE", "ERROR"].includes(valor)) {
    return {
      texto: "Falha",
      classe: "failure"
    };
  }

  return {
    texto: textoSeguro(status),
    classe: "pending"
  };
}

// ==========================================
// REQUISIÇÃO DE AUDITORIA
// ==========================================

async function carregarAuditoria() {

  esconderMensagem();

  btnAtualizar.disabled = true;
  tabela.innerHTML = `
    <tr>
      <td colspan="6" class="loading">
        Carregando registros...
      </td>
    </tr>
  `;

  try {

    const params = new URLSearchParams({
      page: String(pagina),
      limit: String(LIMIT)
    });

    const response = await fetch(
      `${AUDIT_ENDPOINT}?${params.toString()}`,
      {
        method: "GET",
        credentials: "include",
        headers: {
          "Accept": "application/json"
        }
      }
    );

    if (response.status === 401) {
      throw new Error(
        "Sua sessão expirou. Entre novamente no sistema."
      );
    }

    if (response.status === 403) {
      throw new Error(
        "Acesso negado. Esta área é exclusiva para administradores."
      );
    }

    if (!response.ok) {
      throw new Error(
        `Erro ao consultar auditoria. HTTP ${response.status}.`
      );
    }

    const resultado = await response.json();

    if (!Array.isArray(resultado.data)) {
      throw new Error(
        "Formato de resposta inválido da API de auditoria."
      );
    }

    registros = resultado.data;

    const total = Number(resultado.total) || 0;

    totalPaginas = Math.max(
      1,
      Number(resultado.totalPages) ||
      Math.ceil(total / LIMIT)
    );

    pagina = Math.max(
      1,
      Number(resultado.page) || pagina
    );

    if (pagina > totalPaginas) {
      pagina = totalPaginas;
      return await carregarAuditoria();
    }

    atualizarIndicadores(total);

    renderizarTabela();

    atualizarPaginacao();

    container.hidden = false;

  } catch (error) {

    console.error("[AUDITORIA]", error);

    registros = [];

    tabela.innerHTML = `
      <tr>
        <td colspan="6" class="loading">
          Não foi possível carregar os registros.
        </td>
      </tr>
    `;

    mostrarMensagem(error.message, "error");

  } finally {

    btnAtualizar.disabled = false;
  }
}

// ==========================================
// INDICADORES
// ==========================================

function atualizarIndicadores(total) {

  const sucessos = registros.filter(registro =>
    String(registro.status).toUpperCase() === "SUCCESS"
  ).length;

  const falhas = registros.filter(registro =>
    ["FAILED", "FAILURE", "ERROR"].includes(
      String(registro.status).toUpperCase()
    )
  ).length;

  document.getElementById("totalRegistros")
    .textContent = total.toLocaleString("pt-BR");

  document.getElementById("totalSucesso")
    .textContent = sucessos.toLocaleString("pt-BR");

  document.getElementById("totalFalhas")
    .textContent = falhas.toLocaleString("pt-BR");

  document.getElementById("totalPagina")
    .textContent = registros.length.toLocaleString("pt-BR");
}

// ==========================================
// FILTROS
// ==========================================

function obterRegistrosFiltrados() {

  const termo = normalizar(busca.value.trim());

  const statusSelecionado = filtroStatus.value;
  const entidadeSelecionada = filtroEntidade.value;

  return registros.filter(registro => {

    const status = String(
      registro.status || ""
    ).toUpperCase();

    const entidade = String(
      registro.entity || ""
    );

    const pesquisa = normalizar([
      registro.event,
      registro.entity,
      registro.entityId,
      registro.userId,
      registro.userEmail,
      registro.ip
    ].join(" "));

    const correspondeBusca =
      !termo || pesquisa.includes(termo);

    const correspondeStatus =
      !statusSelecionado ||
      status === statusSelecionado ||
      (
        statusSelecionado === "FAILED" &&
        ["FAILURE", "ERROR"].includes(status)
      );

    const correspondeEntidade =
      !entidadeSelecionada ||
      entidade === entidadeSelecionada;

    return (
      correspondeBusca &&
      correspondeStatus &&
      correspondeEntidade
    );
  });
}

// ==========================================
// RENDERIZAÇÃO DA TABELA
// ==========================================

function criarCelula(valor, classe = "") {

  const td = document.createElement("td");

  if (classe) {
    td.className = classe;
  }

  td.textContent = textoSeguro(valor);

  return td;
}

function renderizarTabela() {

  const filtrados = obterRegistrosFiltrados();

  tabela.replaceChildren();

  if (!filtrados.length) {

    const tr = document.createElement("tr");
    const td = document.createElement("td");

    td.colSpan = 6;
    td.className = "loading";
    td.textContent = registros.length
      ? "Nenhum registro corresponde aos filtros."
      : "Nenhuma atividade registrada nesta página.";

    tr.appendChild(td);
    tabela.appendChild(tr);

    return;
  }

  filtrados.forEach(registro => {

    const tr = document.createElement("tr");

    // Evento
    const tdEvento = document.createElement("td");

    const evento = document.createElement("span");
    evento.className = "event-name";
    evento.textContent = obterNomeEvento(registro.event);

    const tipoEvento = document.createElement("span");
    tipoEvento.className = "secondary";
    tipoEvento.textContent = textoSeguro(registro.event);

    tdEvento.append(evento, tipoEvento);

    // Administrador
    const tdUsuario = document.createElement("td");

    const email = document.createElement("strong");
    email.textContent = textoSeguro(registro.userEmail);

    const userId = document.createElement("span");
    userId.className = "secondary";
    userId.textContent = `ID: ${textoSeguro(registro.userId)}`;

    tdUsuario.append(email, userId);

    // Entidade
    const tdEntidade = document.createElement("td");

    const entidade = document.createElement("strong");
    entidade.textContent = textoSeguro(registro.entity);

    const entidadeId = document.createElement("span");
    entidadeId.className = "secondary";
    entidadeId.textContent =
      `ID: ${textoSeguro(registro.entityId)}`;

    tdEntidade.append(entidade, entidadeId);

    // Status
    const tdStatus = document.createElement("td");

    const status = obterStatus(registro.status);

    const badge = document.createElement("span");
    badge.className = `status ${status.classe}`;
    badge.textContent = status.texto;

    tdStatus.appendChild(badge);

    // Data
    const tdData = criarCelula(
      formatarData(registro.occurredAt)
    );

    // Detalhes
    const tdDetalhes = document.createElement("td");

    const btnDetalhes = document.createElement("button");

    btnDetalhes.type = "button";
    btnDetalhes.className = "action-link";
    btnDetalhes.textContent = "Visualizar";

    btnDetalhes.addEventListener("click", () => {
      abrirDetalhes(registro);
    });

    tdDetalhes.appendChild(btnDetalhes);

    tr.append(
      tdEvento,
      tdUsuario,
      tdEntidade,
      tdStatus,
      tdData,
      tdDetalhes
    );

    tabela.appendChild(tr);
  });
}

// ==========================================
// DETALHAMENTO DA OPERAÇÃO
// ==========================================

function adicionarDetalhe(titulo, valor) {

  const bloco = document.createElement("div");
  bloco.className = "detail";

  const label = document.createElement("span");
  label.className = "detail-label";
  label.textContent = titulo;

  const conteudo = document.createElement("span");
  conteudo.className = "detail-value";
  conteudo.textContent = textoSeguro(valor);

  bloco.append(label, conteudo);

  conteudoDetalhes.appendChild(bloco);
}

function abrirDetalhes(registro) {

  conteudoDetalhes.replaceChildren();

  const status = obterStatus(registro.status);

  adicionarDetalhe(
    "Evento",
    obterNomeEvento(registro.event)
  );

  adicionarDetalhe(
    "Identificador do evento",
    registro.event
  );

  adicionarDetalhe(
    "Entidade afetada",
    registro.entity
  );

  adicionarDetalhe(
    "ID da entidade",
    registro.entityId
  );

  adicionarDetalhe(
    "Administrador responsável",
    registro.userEmail
  );

  adicionarDetalhe(
    "ID do usuário",
    registro.userId
  );

  adicionarDetalhe(
    "Resultado da operação",
    status.texto
  );

  adicionarDetalhe(
    "Endereço IP",
    registro.ip
  );

  adicionarDetalhe(
    "Data e horário",
    formatarData(registro.occurredAt)
  );

  modal.classList.add("open");

  document.getElementById("btnFecharModal").focus();
}

function fecharModal() {

  modal.classList.remove("open");
}

// ==========================================
// PAGINAÇÃO
// ==========================================

function atualizarPaginacao() {

  document.getElementById("paginaAtual")
    .textContent = `Página ${pagina} de ${totalPaginas}`;

  document.getElementById("infoPaginacao")
    .textContent =
      `${registros.length} registros nesta página · ` +
      `Total: ${totalPaginas} páginas`;

  btnAnterior.disabled = pagina <= 1;

  btnProximo.disabled = pagina >= totalPaginas;
}

btnAnterior.addEventListener("click", async () => {

  if (pagina <= 1) return;

  pagina--;

  await carregarAuditoria();
});

btnProximo.addEventListener("click", async () => {

  if (pagina >= totalPaginas) return;

  pagina++;

  await carregarAuditoria();
});

// ==========================================
// EVENTOS DOS FILTROS
// ==========================================

busca.addEventListener("input", renderizarTabela);

filtroStatus.addEventListener("change", renderizarTabela);

filtroEntidade.addEventListener("change", renderizarTabela);

// ==========================================
// BOTÕES
// ==========================================

btnAtualizar.addEventListener("click", () => {
  carregarAuditoria();
});

document.getElementById("btnFecharModal")
  .addEventListener("click", fecharModal);

modal.addEventListener("click", event => {

  if (event.target === modal) {
    fecharModal();
  }
});

document.addEventListener("keydown", event => {

  if (event.key === "Escape") {
    fecharModal();
  }
});

document.getElementById("btnVoltar")
  .addEventListener("click", () => {

    if (history.length > 1) {
      history.back();
    } else {
      window.location.href = "./admin.html";
    }
  });

// ==========================================
// INICIALIZAÇÃO
// ==========================================

carregarAuditoria();