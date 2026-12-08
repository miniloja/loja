import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

// Substitua pelos dados do seu app Web no Firebase Console
const firebaseConfig = {
  apiKey: "AIzaSyA5vLl-xMTeFcradRv-O5ib4SefSuldaPo",
  authDomain: "miniloja-65c32.firebaseapp.com",
  projectId: "miniloja-65c32",
  storageBucket: "miniloja-65c32.firebasestorage.app",
  messagingSenderId: "1003045196738",
  appId: "1:1003045196738:web:e301cf619626e4b45dfc5b",
};

// Configuração do Cloudinary (Upload Preset configurado como Unsigned)
const CLOUDINARY_CLOUD_NAME = "uoheb1ya";
const CLOUDINARY_UPLOAD_PRESET = "miniloja";
const MAX_IMAGE_WIDTH = 800;
const IMAGE_QUALITY = 0.78;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Auth e containers principais
const loginBox = document.getElementById("login-box");
const adminBox = document.getElementById("admin-box");
const loginForm = document.getElementById("login-form");
const loginStatus = document.getElementById("login-status");
const btnSair = document.getElementById("btn-sair");

const authTitulo = document.getElementById("auth-titulo");
const authSubtitulo = document.getElementById("auth-subtitulo");
const cadastroExtras = document.getElementById("cadastro-extras");
const inputCadNomeLoja = document.getElementById("cad-nome-loja");
const inputCadSlugLoja = document.getElementById("cad-slug-loja");
const cadSlugPreview = document.getElementById("cad-slug-preview");
const inputCadWhatsapp = document.getElementById("cad-whatsapp");
const btnAuthSubmit = document.getElementById("btn-auth-submit");
const authSwitchTexto = document.getElementById("auth-switch-texto");
const btnAlternarModo = document.getElementById("btn-alternar-modo");

const lojaNomeInfo = document.getElementById("loja-nome-info");
const lojaIdInfo = document.getElementById("loja-id-info");

// Busca e chips
const adminSearchInput = document.getElementById("admin-search-input");
const adminClearSearch = document.getElementById("admin-clear-search");
const adminChipsBar = document.getElementById("admin-chips-bar");
const adminMsg = document.getElementById("admin-msg");
const listaAdmin = document.getElementById("lista-admin");

// Modal de Configurações (WhatsApp + Link da Vitrine)
const btnAbrirConfig = document.getElementById("btn-abrir-config");
const configDialog = document.getElementById("config-dialog");
const btnFecharConfig = document.getElementById("btn-fechar-config");
const lojaConfigForm = document.getElementById("loja-config-form");
const inputLojaWhatsapp = document.getElementById("loja-whatsapp");
const inputLojaUrl = document.getElementById("loja-url-vitrine");
const btnCopiarUrl = document.getElementById("btn-copiar-url");
const lojaConfigMsg = document.getElementById("loja-config-msg");

// Modal de Produto
const btnAbrirNovoProduto = document.getElementById("btn-abrir-novo-produto");
const produtoDialog = document.getElementById("produto-dialog");
const btnFecharProduto = document.getElementById("btn-fechar-produto");
const formTitulo = document.getElementById("form-titulo");
const produtoForm = document.getElementById("produto-form");
const btnLimpar = document.getElementById("btn-limpar");

const inputId = document.getElementById("prod-id");
const inputName = document.getElementById("prod-name");
const inputCategory = document.getElementById("prod-category");
const inputPrice = document.getElementById("prod-price");
const inputStock = document.getElementById("prod-stock");
const inputImage = document.getElementById("prod-image");
const inputImageFile = document.getElementById("prod-image-file");
const uploadStatusEl = document.getElementById("prod-upload-status");
const inputDesc = document.getElementById("prod-desc");

let lojaAtualId = null;
let produtosCache = [];
let categoriaSelecionada = "todos";
let termoBusca = "";
let modoCadastro = false;
let slugEditadoManualmente = false;

function normalizarTexto(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function formatarRotuloCategoria(catNormalizada) {
  if (!catNormalizada) return "";
  return catNormalizada.charAt(0).toUpperCase() + catNormalizada.slice(1);
}

function formatarWhatsApp(rawPhone) {
  const digitos = String(rawPhone || "").replace(/\D/g, "");
  if (digitos.length < 10) return "";
  return digitos.startsWith("55") ? digitos : `55${digitos}`;
}

function gerarSlugLoja(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
}

function atualizarPreviewSlug() {
  if (!cadSlugPreview) return;
  const slugAtual = gerarSlugLoja(inputCadSlugLoja?.value);
  cadSlugPreview.textContent = `Vitrine: ?loja=${slugAtual || "seu-slug"}`;
}

function atualizarBotaoSubmit(iconeClasse, texto) {
  if (!btnAuthSubmit) return;
  btnAuthSubmit.innerHTML = `<i class="${iconeClasse}"></i><span>${texto}</span>`;
}

function definirModoCadastro(ativo) {
  modoCadastro = Boolean(ativo);
  if (loginStatus) loginStatus.textContent = "";

  if (cadastroExtras) {
    cadastroExtras.hidden = !modoCadastro;
  }

  if (authTitulo) {
    authTitulo.innerHTML = modoCadastro
      ? `<i class="iconoir-store"></i> Criar sua Loja`
      : `<i class="iconoir-store"></i> Entrar no Painel`;
  }

  if (authSubtitulo) {
    authSubtitulo.textContent = modoCadastro
      ? "Cadastre sua loja e gere o link da sua vitrine para o Instagram."
      : "Acesse com o e-mail e senha do dono da loja.";
  }

  if (modoCadastro) {
    atualizarBotaoSubmit("iconoir-plus-circle", "Criar loja");
  } else {
    atualizarBotaoSubmit("iconoir-log-in", "Entrar");
  }

  if (authSwitchTexto) {
    authSwitchTexto.textContent = modoCadastro ? "Já tem uma loja?" : "Ainda não tem loja?";
  }

  if (btnAlternarModo) {
    btnAlternarModo.textContent = modoCadastro ? "Entrar" : "Cadastrar loja";
  }

  if (loginForm?.senha) {
    loginForm.senha.setAttribute("autocomplete", modoCadastro ? "new-password" : "current-password");
  }

  if (modoCadastro) {
    slugEditadoManualmente = false;
    if (inputCadNomeLoja && inputCadSlugLoja && !inputCadSlugLoja.value) {
      inputCadSlugLoja.value = gerarSlugLoja(inputCadNomeLoja.value);
    }
    atualizarPreviewSlug();
    inputCadNomeLoja?.focus();
  } else {
    loginForm?.email?.focus();
  }
}

function obterUrlVitrine(slugLoja) {
  if (!slugLoja) return "";
  const url = new URL("./index.html", window.location.href);
  url.searchParams.set("loja", slugLoja);
  return url.toString();
}

function atualizarCampoUrlVitrine() {
  if (inputLojaUrl) {
    inputLojaUrl.value = obterUrlVitrine(lojaAtualId);
  }
}

async function copiarTextoAreaTransferencia(texto) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    await navigator.clipboard.writeText(texto);
    return true;
  }

  if (inputLojaUrl) {
    inputLojaUrl.focus();
    inputLojaUrl.select();
    return document.execCommand("copy");
  }
  return false;
}

function abrirDialog(dialogEl) {
  if (!dialogEl) return;
  if (typeof dialogEl.showModal === "function") {
    if (!dialogEl.open) dialogEl.showModal();
  } else {
    dialogEl.setAttribute("open", "");
  }
}

function fecharDialog(dialogEl) {
  if (!dialogEl) return;
  if (typeof dialogEl.close === "function") {
    if (dialogEl.open) dialogEl.close();
  } else {
    dialogEl.removeAttribute("open");
  }
}

function lerImagemParaCanvas(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Falha ao carregar imagem."));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("Falha ao ler arquivo."));
    reader.readAsDataURL(file);
  });
}

async function comprimirImagem(file, maxWidth = MAX_IMAGE_WIDTH, quality = IMAGE_QUALITY) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem válido.");
  }

  const img = await lerImagemParaCanvas(file);
  const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
  const targetWidth = Math.round(img.width * ratio);
  const targetHeight = Math.round(img.height * ratio);

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const mimeType = "image/jpeg";
  const blob = await new Promise((resolve) => {
    canvas.toBlob((result) => resolve(result), mimeType, quality);
  });

  if (!blob) {
    throw new Error("Não foi possível comprimir a imagem.");
  }

  const baseName = file.name.replace(/\.[^.]+$/, "") || "produto";
  return new File([blob], `${baseName}.jpg`, { type: mimeType });
}

async function uploadParaCloudinary(file) {
  if (
    !CLOUDINARY_CLOUD_NAME ||
    CLOUDINARY_CLOUD_NAME === "SEU_CLOUD_NAME" ||
    !CLOUDINARY_UPLOAD_PRESET ||
    CLOUDINARY_UPLOAD_PRESET === "SEU_UNSIGNED_UPLOAD_PRESET"
  ) {
    throw new Error("Configure CLOUDINARY_CLOUD_NAME e CLOUDINARY_UPLOAD_PRESET no admin.js.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  if (lojaAtualId) {
    formData.append("folder", `vitrineloja/${lojaAtualId}`);
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;
  const response = await fetch(endpoint, {
    method: "POST",
    body: formData
  });

  if (!response.ok) {
    throw new Error("Falha no upload para o Cloudinary.");
  }

  const data = await response.json();
  if (!data.secure_url) {
    throw new Error("Cloudinary não retornou a URL da imagem.");
  }

  return data.secure_url;
}

async function resolverLojaDoDono(uid) {
  const params = new URLSearchParams(window.location.search);
  const lojaParam = params.get("loja");

  if (lojaParam) {
    const lojaSnap = await getDoc(doc(db, "lojas", lojaParam));
    if (lojaSnap.exists() && lojaSnap.data().ownerId === uid) {
      return { id: lojaSnap.id, ...lojaSnap.data() };
    }
    return null;
  }

  const q = query(collection(db, "lojas"), where("ownerId", "==", uid));
  const snap = await getDocs(q);
  if (snap.empty) return null;

  const primeiro = snap.docs[0];
  return { id: primeiro.id, ...primeiro.data() };
}

function limparFormulario({ manterModalAberto = false } = {}) {
  inputId.disabled = false;
  inputId.value = "";
  inputName.value = "";
  inputCategory.value = "";
  inputPrice.value = "";
  inputStock.value = "true";
  inputImage.value = "";
  if (inputImageFile) inputImageFile.value = "";
  if (uploadStatusEl) uploadStatusEl.textContent = "";
  inputDesc.value = "";
  formTitulo.innerHTML = `<i class="iconoir-box"></i> Novo produto`;
  if (!manterModalAberto) {
    fecharDialog(produtoDialog);
  }
}

function abrirNovoProdutoModal() {
  limparFormulario({ manterModalAberto: true });
  abrirDialog(produtoDialog);
  inputId.focus();
}

function abrirEditarProdutoModal(produto) {
  inputId.value = produto.id;
  inputId.disabled = true;
  inputName.value = produto.name || "";
  inputCategory.value = produto.category || "";
  inputPrice.value = produto.price ?? "";
  inputStock.value = String(Boolean(produto.inStock));
  inputImage.value = produto.image || "";
  if (inputImageFile) inputImageFile.value = "";
  if (uploadStatusEl) uploadStatusEl.textContent = "";
  inputDesc.value = produto.longDesc || "";
  formTitulo.innerHTML = `<i class="iconoir-edit-pencil"></i> Editando: ${produto.id}`;
  abrirDialog(produtoDialog);
  inputName.focus();
}

function renderizarChipsAdmin() {
  if (!adminChipsBar) return;

  const categoriasUnicas = Array.from(
    new Set(
      produtosCache
        .map((p) => normalizarTexto(p.category))
        .filter(Boolean)
    )
  );

  if (categoriaSelecionada !== "todos" && !categoriasUnicas.includes(categoriaSelecionada)) {
    categoriaSelecionada = "todos";
  }

  const chipTodos = `<button type="button" class="chip ${categoriaSelecionada === "todos" ? "active" : ""}" data-cat="todos">Todos</button>`;
  const chipsDinamicos = categoriasUnicas
    .map((cat) => {
      const ativo = categoriaSelecionada === cat ? "active" : "";
      return `<button type="button" class="chip ${ativo}" data-cat="${cat}">${formatarRotuloCategoria(cat)}</button>`;
    })
    .join("");

  adminChipsBar.innerHTML = chipTodos + chipsDinamicos;
}

function obterProdutosFiltrados() {
  const buscaNorm = normalizarTexto(termoBusca);

  return produtosCache.filter((prod) => {
    const catNorm = normalizarTexto(prod.category);
    const bateCategoria = categoriaSelecionada === "todos" || catNorm === categoriaSelecionada;
    const bateBusca =
      !buscaNorm ||
      normalizarTexto(prod.name).includes(buscaNorm) ||
      normalizarTexto(prod.id).includes(buscaNorm) ||
      catNorm.includes(buscaNorm);

    return bateCategoria && bateBusca;
  });
}

function renderizarListaAdmin() {
  const itens = obterProdutosFiltrados();

  if (produtosCache.length === 0) {
    listaAdmin.innerHTML = "<p>Nenhum produto cadastrado ainda. Clique em <strong>Novo produto</strong> para começar.</p>";
    return;
  }

  if (itens.length === 0) {
    listaAdmin.innerHTML = "<p>Nenhum produto encontrado para a busca ou categoria selecionada.</p>";
    return;
  }

  listaAdmin.innerHTML = "";
  itens.forEach((prod) => {
    const linha = document.createElement("div");
    linha.className = "item-prod";

    const info = document.createElement("div");
    const precoFmt = Number(prod.price || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL"
    });
    const statusTxt = prod.inStock ? "Disponível" : "Esgotado";
    const catTxt = prod.category ? ` • ${prod.category}` : "";

    info.innerHTML = `
      <div><strong>${prod.name || prod.id}</strong> <span>(${prod.id})</span></div>
      <div class="item-prod-meta">${precoFmt} • ${statusTxt}${catTxt}</div>
    `;

    const acoes = document.createElement("div");
    acoes.className = "item-prod-acoes";

    const btnEditar = document.createElement("button");
    btnEditar.type = "button";
    btnEditar.innerHTML = `<i class="iconoir-edit-pencil"></i><span>Editar</span>`;
    btnEditar.addEventListener("click", () => abrirEditarProdutoModal(prod));

    const btnExcluir = document.createElement("button");
    btnExcluir.type = "button";
    btnExcluir.className = "btn-danger";
    btnExcluir.innerHTML = `<i class="iconoir-trash"></i><span>Excluir</span>`;
    btnExcluir.addEventListener("click", async () => {
      await deleteDoc(doc(db, "lojas", lojaAtualId, "produtos", prod.id));
      produtosCache = produtosCache.filter((item) => item.id !== prod.id);
      adminMsg.textContent = `Produto ${prod.id} removido.`;
      renderizarChipsAdmin();
      renderizarListaAdmin();
    });

    acoes.append(btnEditar, btnExcluir);
    linha.append(info, acoes);
    listaAdmin.appendChild(linha);
  });
}

async function carregarListaProdutos() {
  if (!lojaAtualId) return;
  listaAdmin.innerHTML = "<p>Carregando produtos...</p>";

  const snap = await getDocs(collection(db, "lojas", lojaAtualId, "produtos"));
  produtosCache = snap.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data()
  }));

  renderizarChipsAdmin();
  renderizarListaAdmin();
}

// Alternância Login / Cadastro e Submit
btnAlternarModo?.addEventListener("click", (e) => {
  e.preventDefault();
  definirModoCadastro(!modoCadastro);
});

inputCadNomeLoja?.addEventListener("input", () => {
  if (!modoCadastro || slugEditadoManualmente) return;
  if (inputCadSlugLoja) {
    inputCadSlugLoja.value = gerarSlugLoja(inputCadNomeLoja.value);
  }
  atualizarPreviewSlug();
});

inputCadSlugLoja?.addEventListener("input", () => {
  slugEditadoManualmente = inputCadSlugLoja.value.trim().length > 0;
  const limpo = gerarSlugLoja(inputCadSlugLoja.value);
  if (inputCadSlugLoja.value !== limpo) {
    inputCadSlugLoja.value = limpo;
  }
  atualizarPreviewSlug();
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = loginForm.email.value.trim();
  const senha = loginForm.senha.value;

  if (!modoCadastro) {
    loginStatus.textContent = "Entrando...";
    try {
      await signInWithEmailAndPassword(auth, email, senha);
      loginStatus.textContent = "";
    } catch (err) {
      console.error("Erro Auth:", err.code, err.message);
      loginStatus.textContent = `Falha no login (${err.code || "verifique e-mail e senha"}).`;
    }
    return;
  }

  const nomeLoja = inputCadNomeLoja?.value.trim() || "";
  const slugLoja = gerarSlugLoja(inputCadSlugLoja?.value || nomeLoja);
  const whatsappBruto = inputCadWhatsapp?.value.trim() || "";
  const whatsappFormatado = whatsappBruto ? formatarWhatsApp(whatsappBruto) : "";

  if (!nomeLoja) {
    loginStatus.textContent = "Informe o nome da loja ou @ do Instagram.";
    inputCadNomeLoja?.focus();
    return;
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slugLoja) || slugLoja.length < 2) {
    loginStatus.textContent = "Escolha um ID válido para a vitrine (ex.: studio-bella).";
    inputCadSlugLoja?.focus();
    return;
  }

  if (whatsappBruto && !whatsappFormatado) {
    loginStatus.textContent = "Informe um WhatsApp válido com DDD ou deixe em branco.";
    inputCadWhatsapp?.focus();
    return;
  }

  loginStatus.textContent = "Verificando disponibilidade e criando loja...";

  try {
    const lojaRef = doc(db, "lojas", slugLoja);
    const lojaExistente = await getDoc(lojaRef);
    if (lojaExistente.exists()) {
      loginStatus.textContent = `O link "${slugLoja}" já está em uso. Tente outro ID.`;
      inputCadSlugLoja?.focus();
      return;
    }

    const cred = await createUserWithEmailAndPassword(auth, email, senha);

    await setDoc(lojaRef, {
      nome: nomeLoja,
      ownerId: cred.user.uid,
      whatsapp: whatsappFormatado
    });

    loginStatus.textContent = "";
  } catch (err) {
    console.error("Erro ao cadastrar loja:", err.code, err.message);
    loginStatus.textContent = `Não foi possível cadastrar (${err.code || "tente novamente"}).`;
  }
});

btnSair.addEventListener("click", async () => {
  await signOut(auth);
});

// Eventos de busca e chips
adminSearchInput.addEventListener("input", (e) => {
  termoBusca = e.target.value;
  adminClearSearch.classList.toggle("visible", termoBusca.trim().length > 0);
  renderizarListaAdmin();
});

adminClearSearch.addEventListener("click", () => {
  adminSearchInput.value = "";
  termoBusca = "";
  adminClearSearch.classList.remove("visible");
  renderizarListaAdmin();
  adminSearchInput.focus();
});

adminChipsBar.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip[data-cat]");
  if (!chip) return;
  categoriaSelecionada = chip.dataset.cat;
  renderizarChipsAdmin();
  renderizarListaAdmin();
});

// Modal de Config (WhatsApp + Link da Vitrine)
btnAbrirConfig.addEventListener("click", () => {
  if (lojaConfigMsg) lojaConfigMsg.textContent = "";
  atualizarCampoUrlVitrine();
  abrirDialog(configDialog);
  inputLojaWhatsapp.focus();
});

btnFecharConfig.addEventListener("click", () => fecharDialog(configDialog));

btnCopiarUrl?.addEventListener("click", async () => {
  const urlAtual = obterUrlVitrine(lojaAtualId);
  if (!urlAtual) return;

  try {
    const ok = await copiarTextoAreaTransferencia(urlAtual);
    if (!ok) throw new Error("Falha ao copiar");

    const span = btnCopiarUrl.querySelector("span");
    if (span) span.textContent = "Copiado!";
    if (lojaConfigMsg) lojaConfigMsg.textContent = "Link da vitrine copiado para a área de transferência.";

    setTimeout(() => {
      if (span) span.textContent = "Copiar";
    }, 1800);
  } catch (err) {
    console.error(err);
    if (lojaConfigMsg) {
      lojaConfigMsg.textContent = "Não foi possível copiar automaticamente. Selecione e copie o link.";
    }
  }
});

lojaConfigForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!lojaAtualId) return;

  const whatsappFormatado = formatarWhatsApp(inputLojaWhatsapp.value);
  if (!whatsappFormatado) {
    if (lojaConfigMsg) {
      lojaConfigMsg.textContent = "Informe um número válido com DDD (ex.: 5582999999999).";
    }
    return;
  }

  try {
    await setDoc(
      doc(db, "lojas", lojaAtualId),
      { whatsapp: whatsappFormatado },
      { merge: true }
    );
    inputLojaWhatsapp.value = whatsappFormatado;
    if (lojaConfigMsg) {
      lojaConfigMsg.textContent = "WhatsApp da loja salvo com sucesso.";
    }
    adminMsg.textContent = "Configurações da loja atualizadas.";
  } catch (err) {
    console.error(err);
    if (lojaConfigMsg) {
      lojaConfigMsg.textContent = "Erro ao salvar o WhatsApp. Confira suas permissões.";
    }
  }
});

// Compressão + Upload da imagem do produto
if (inputImageFile) {
  inputImageFile.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const originalKb = (file.size / 1024).toFixed(0);
      if (uploadStatusEl) uploadStatusEl.textContent = `Comprimindo (${originalKb} KB)...`;

      const arquivoComprimido = await comprimirImagem(file);
      const comprimidoKb = (arquivoComprimido.size / 1024).toFixed(0);

      if (uploadStatusEl) {
        uploadStatusEl.textContent = `Enviando (${comprimidoKb} KB)...`;
      }

      const secureUrl = await uploadParaCloudinary(arquivoComprimido);
      inputImage.value = secureUrl;

      if (uploadStatusEl) {
        uploadStatusEl.textContent = `Imagem enviada (${originalKb} KB → ${comprimidoKb} KB).`;
      }
    } catch (err) {
      console.error(err);
      if (uploadStatusEl) {
        uploadStatusEl.textContent = err.message || "Erro ao processar/enviar imagem.";
      }
    } finally {
      inputImageFile.value = "";
    }
  });
}

// Modal de Produto
btnAbrirNovoProduto.addEventListener("click", abrirNovoProdutoModal);
btnFecharProduto.addEventListener("click", () => fecharDialog(produtoDialog));
btnLimpar.addEventListener("click", () => limparFormulario({ manterModalAberto: true }));

produtoForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!lojaAtualId) return;

  const prodId = inputId.value.trim();
  const payload = {
    id: prodId,
    name: inputName.value.trim(),
    category: inputCategory.value.trim(),
    price: Number(inputPrice.value),
    inStock: inputStock.value === "true",
    image: inputImage.value.trim(),
    longDesc: inputDesc.value.trim()
  };

  try {
    await setDoc(doc(db, "lojas", lojaAtualId, "produtos", prodId), payload, { merge: true });
    adminMsg.textContent = `Produto "${payload.name}" salvo com sucesso.`;
    limparFormulario({ manterModalAberto: false });
    await carregarListaProdutos();
  } catch (err) {
    console.error(err);
    adminMsg.textContent = "Erro ao salvar. Confirme se você é o dono desta loja.";
  }
});

// Fechar modais clicando fora (backdrop)
[configDialog, produtoDialog].forEach((dlg) => {
  if (!dlg) return;
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) fecharDialog(dlg);
  });
});

// Estado da autenticação
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    lojaAtualId = null;
    produtosCache = [];
    adminBox.hidden = true;
    loginBox.hidden = false;
    return;
  }

  const loja = await resolverLojaDoDono(user.uid);
  if (!loja) {
    loginStatus.textContent = "Esta conta não é dona de nenhuma loja cadastrada.";
    adminBox.hidden = true;
    loginBox.hidden = false;
    return;
  }

  lojaAtualId = loja.id;
  lojaNomeInfo.textContent = loja.nome || loja.id;
  lojaIdInfo.textContent = ` (ID: ${loja.id})`;
  atualizarCampoUrlVitrine();
  if (inputLojaWhatsapp) {
    inputLojaWhatsapp.value = loja.whatsapp || "";
  }
  if (lojaConfigMsg) {
    lojaConfigMsg.textContent = "";
  }
  loginBox.hidden = true;
  adminBox.hidden = false;
  await carregarListaProdutos();
});