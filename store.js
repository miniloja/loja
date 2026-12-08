import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
	getFirestore,
	collection,
	doc,
	getDoc,
	getDocs
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

// Substitua pelos dados do seu app Web no Firebase Console (miniloja-65c32)
const firebaseConfig = {
	apiKey: "AIzaSyA5vLl-xMTeFcradRv-O5ib4SefSuldaPo",
  authDomain: "miniloja-65c32.firebaseapp.com",
  projectId: "miniloja-65c32",
  storageBucket: "miniloja-65c32.firebasestorage.app",
  messagingSenderId: "1003045196738",
  appId: "1:1003045196738:web:e301cf619626e4b45dfc5b",
};

// Fallback caso o documento lojas/{lojaId} não tenha o campo "whatsapp"
const DEFAULT_WHATSAPP_NUMBER = "5582999999999";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let products = [];
let whatsappNumber = DEFAULT_WHATSAPP_NUMBER;

let selectedCategory = "todos";
let searchQuery = "";
let favorites = {}; // { [productId]: true }
let cart = {};      // { [productId]: quantity }
let activeDetailProductId = null;
let resolvedAddress = null;
let lastFetchedCep = "";

const storeNameEl = document.getElementById("storeNameEl");
const storeBannerTitle = document.getElementById("storeBannerTitle");
const storeBannerDesc = document.getElementById("storeBannerDesc");

const searchInput = document.getElementById("searchInput");
const clearSearchBtn = document.getElementById("clearSearchBtn");
const chipsBar = document.getElementById("chipsBar");
const catalogGrid = document.getElementById("catalogGrid");

const headerCartCount = document.getElementById("headerCartCount");
const floatingCartBar = document.getElementById("floatingCartBar");
const floatingCountText = document.getElementById("floatingCountText");
const floatingTotalText = document.getElementById("floatingTotalText");

const productDialog = document.getElementById("productDialog");
const dialogProductTitle = document.getElementById("dialogProductTitle");
const dialogProductImg = document.getElementById("dialogProductImg");
const dialogStockSlot = document.getElementById("dialogStockSlot");
const dialogProductLongDesc = document.getElementById("dialogProductLongDesc");
const dialogActionSlot = document.getElementById("dialogActionSlot");

const cartDialog = document.getElementById("cartDialog");
const cartItemsContainer = document.getElementById("cartItemsContainer");
const cartTotalValue = document.getElementById("cartTotalValue");
const customerFormBox = document.getElementById("customerFormBox");
const customerNameInput = document.getElementById("customerNameInput");
const cepInput = document.getElementById("cepInput");
const cepStatus = document.getElementById("cepStatus");
const addressBox = document.getElementById("addressBox");
const addressSummary = document.getElementById("addressSummary");
const addressNumberInput = document.getElementById("addressNumberInput");
const addressComplementInput = document.getElementById("addressComplementInput");
const checkoutWhatsappBtn = document.getElementById("checkoutWhatsappBtn");

function getStoreId() {
	const params = new URLSearchParams(window.location.search);
	return params.get("loja") || "lojas";
}

function normalizeText(value) {
	return String(value || "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.trim()
		.replace(/\s+/g, " ")
		.toLowerCase();
}

function normalizeCategory(rawCategory) {
	return normalizeText(rawCategory);
}

function formatCategoryLabel(normalizedCat) {
	if (!normalizedCat) return "";
	return normalizedCat.charAt(0).toUpperCase() + normalizedCat.slice(1);
}

function normalizeWhatsAppNumber(rawPhone) {
	const cleanPhone = String(rawPhone || "").replace(/\D/g, "");
	if (cleanPhone.length < 10) return "";
	return cleanPhone.startsWith("55") ? cleanPhone : `55${cleanPhone}`;
}

function formatBRL(value) {
	return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatCepMask(digits) {
	const clean = digits.replace(/\D/g, "").slice(0, 8);
	if (clean.length <= 5) return clean;
	return `${clean.slice(0, 5)}-${clean.slice(5)}`;
}

function getProductById(id) {
	return products.find((p) => p.id === id);
}

function getFilteredProducts() {
	const normalizedQuery = normalizeText(searchQuery);
	const normalizedSelected = normalizeCategory(selectedCategory);

	return products.filter((product) => {
		const productCategory = normalizeCategory(product.category);
		const matchesCategory =
			normalizedSelected === "todos" || productCategory === normalizedSelected;
		const matchesSearch =
			!normalizedQuery ||
			normalizeText(product.name).includes(normalizedQuery) ||
			productCategory.includes(normalizedQuery);
		return matchesCategory && matchesSearch;
	});
}

function renderCategoryChips() {
	if (!chipsBar) return;

	const uniqueCategories = Array.from(
		new Set(
			products
				.map((p) => normalizeCategory(p.category))
				.filter(Boolean)
		)
	);

	if (selectedCategory !== "todos" && !uniqueCategories.includes(selectedCategory)) {
		selectedCategory = "todos";
	}

	const allChipHtml = `<button class="chip ${selectedCategory === "todos" ? "active" : ""}" type="button" data-category="todos">Todos</button>`;
	const dynamicChipsHtml = uniqueCategories
		.map((cat) => {
			const isActive = selectedCategory === cat ? "active" : "";
			return `<button class="chip ${isActive}" type="button" data-category="${cat}">${formatCategoryLabel(cat)}</button>`;
		})
		.join("");

	chipsBar.innerHTML = allChipHtml + dynamicChipsHtml;
}

function prepareStockAlertWhatsApp(productId) {
	const product = getProductById(productId);
	if (!product) return;

	const lines = [
		"Olá! Gostaria de ser avisado quando este item voltar ao estoque:",
		"",
		`• *${product.name}*`
	];

	const message = encodeURIComponent(lines.join("\n"));
	const url = `https://wa.me/${whatsappNumber}?text=${message}`;
	window.open(url, "_blank", "noopener,noreferrer");
}

function renderNotifyButton(product, compact = false) {
	const extraStyle = compact ? 'style="width: auto; padding: 10px 14px;"' : "";
	return `
		<button
			class="btn-notify"
			type="button"
			data-notify-id="${product.id}"
			${extraStyle}
		>
			<i class="iconoir-bell"></i>
			<span>Avisar</span>
		</button>
	`;
}

function renderCardPriceOrStock(product) {
	if (!product.inStock) {
		return `<span class="stock-badge">Sem estoque</span>`;
	}
	return `<div class="card-price">${formatBRL(product.price)}</div>`;
}

function renderCardAction(product) {
	if (!product.inStock) {
		return renderNotifyButton(product, false);
	}

	const qty = cart[product.id] || 0;

	if (qty > 0) {
		return `
			<div class="card-stepper" role="group" aria-label="Quantidade de ${product.name}">
				<button
					class="stepper-btn"
					type="button"
					data-step-id="${product.id}"
					data-delta="-1"
					aria-label="Diminuir quantidade de ${product.name}"
				>
					<i class="iconoir-minus"></i>
				</button>
				<span class="stepper-qty">${qty}</span>
				<button
					class="stepper-btn"
					type="button"
					data-step-id="${product.id}"
					data-delta="1"
					aria-label="Aumentar quantidade de ${product.name}"
				>
					<i class="iconoir-plus"></i>
				</button>
			</div>
		`;
	}

	return `
		<button class="btn-buy-outline" type="button" data-buy-id="${product.id}">
			<i class="iconoir-shopping-bag"></i>
			<span>Comprar</span>
		</button>
	`;
}

function renderCatalog(isLoading = false, errorMsg = "") {
	if (isLoading) {
		catalogGrid.innerHTML = `<div class="empty-catalog">Carregando produtos...</div>`;
		return;
	}

	if (errorMsg) {
		catalogGrid.innerHTML = `<div class="empty-catalog">${errorMsg}</div>`;
		return;
	}

	const items = getFilteredProducts();

	if (items.length === 0) {
		catalogGrid.innerHTML = `<div class="empty-catalog">Nenhum item encontrado para o filtro atual.</div>`;
		return;
	}

	catalogGrid.innerHTML = items.map((product) => {
		const isFav = Boolean(favorites[product.id]);
		return `
			<article class="card" data-id="${product.id}" tabindex="0" role="button" aria-label="Ver detalhes de ${product.name}">
				<div class="card-img-wrap">
					<img src="${product.image || ""}" alt="${product.name || "Produto"}" loading="lazy" />
					<button
						class="btn-favorite ${isFav ? "active" : ""}"
						type="button"
						data-fav-id="${product.id}"
						aria-label="${isFav ? "Remover dos favoritos" : "Favoritar"} ${product.name}"
						aria-pressed="${isFav}"
					>
						<i class="iconoir-heart"></i>
					</button>
				</div>
				<div class="card-body">
					<h3 class="card-title">${product.name || "Sem título"}</h3>
					${renderCardPriceOrStock(product)}
					<div class="card-action-slot">
						${renderCardAction(product)}
					</div>
				</div>
			</article>
		`;
	}).join("");
}

function toggleFavorite(productId) {
	if (favorites[productId]) {
		delete favorites[productId];
	} else {
		favorites[productId] = true;
	}
	renderCatalog();
}

function renderProductDialogBody(product) {
	if (!product.inStock) {
		dialogStockSlot.innerHTML = `<div class="detail-stock-badge">Sem estoque</div>`;
		dialogActionSlot.innerHTML = renderNotifyButton(product, true);
	} else {
		dialogStockSlot.innerHTML = `<div class="detail-price">${formatBRL(product.price)}</div>`;
		dialogActionSlot.innerHTML = `
			<button class="btn-buy-outline" style="margin-top: 0; width: auto; padding: 10px 16px;" id="dialogBuyBtn" type="button">
				<i class="iconoir-shopping-bag"></i>
				<span>Comprar</span>
			</button>
		`;
		const buyBtn = document.getElementById("dialogBuyBtn");
		if (buyBtn) {
			buyBtn.addEventListener("click", () => {
				changeQty(product.id, 1);
				productDialog.close();
			});
		}
	}
}

function openProductDetails(productId) {
	const product = getProductById(productId);
	if (!product) return;

	activeDetailProductId = product.id;
	dialogProductTitle.textContent = product.name;
	dialogProductImg.src = product.image || "";
	dialogProductImg.alt = product.name;
	dialogProductLongDesc.textContent = product.longDesc || "";
	renderProductDialogBody(product);

	if (typeof productDialog.showModal === "function") {
		productDialog.showModal();
	}
}

function changeQty(productId, delta) {
	const product = getProductById(productId);
	if (!product || (!product.inStock && delta > 0)) return;

	const nextQty = (cart[productId] || 0) + delta;
	if (nextQty <= 0) {
		delete cart[productId];
	} else {
		cart[productId] = nextQty;
	}

	updateCartUI();
	renderCatalog();
	if (cartDialog.open) {
		renderCartModal();
	}
}

function removeItem(productId) {
	delete cart[productId];
	updateCartUI();
	renderCatalog();
	if (cartDialog.open) {
		renderCartModal();
	}
}

function getCartSummary() {
	let totalItems = 0;
	let totalAmount = 0;
	const entries = [];

	for (const [id, qty] of Object.entries(cart)) {
		const product = getProductById(id);
		if (!product || !product.inStock || qty <= 0) continue;
		const subtotal = Number(product.price || 0) * qty;
		totalItems += qty;
		totalAmount += subtotal;
		entries.push({ product, qty, subtotal });
	}

	return { totalItems, totalAmount, entries };
}

function setCepStatus(message, type = "") {
	cepStatus.textContent = message;
	cepStatus.className = `cep-status ${type}`.trim();
}

function resetAddressFields(keepStatus = false) {
	resolvedAddress = null;
	addressBox.classList.remove("visible");
	addressSummary.textContent = "";
	addressNumberInput.value = "";
	addressComplementInput.value = "";
	if (!keepStatus) {
		setCepStatus("");
	}
}

async function lookupCep(rawCep) {
	const digits = rawCep.replace(/\D/g, "");
	if (digits.length !== 8) {
		resetAddressFields(false);
		return;
	}

	if (digits === lastFetchedCep && resolvedAddress) {
		return;
	}

	lastFetchedCep = digits;
	setCepStatus("Buscando endereço na BrasilAPI...", "");

	try {
		const response = await fetch(`https://brasilapi.com.br/api/cep/v2/${digits}`);
		if (!response.ok) {
			throw new Error("CEP não encontrado");
		}
		const data = await response.json();

		resolvedAddress = {
			cep: formatCepMask(data.cep || digits),
			street: data.street || "Logradouro não informado",
			neighborhood: data.neighborhood || "Bairro não informado",
			city: data.city || "",
			state: data.state || ""
		};

		const cityUf = [resolvedAddress.city, resolvedAddress.state].filter(Boolean).join(" - ");
		addressSummary.innerHTML = `
			<strong>${resolvedAddress.street}</strong><br />
			${resolvedAddress.neighborhood}${cityUf ? ` • ${cityUf}` : ""} (CEP ${resolvedAddress.cep})
		`;
		addressBox.classList.add("visible");
		setCepStatus("Endereço localizado. Informe o número e, se quiser, o complemento.", "success");
		addressNumberInput.focus();
	} catch (err) {
		resetAddressFields(true);
		setCepStatus("CEP não encontrado ou inválido. Verifique e tente novamente.", "error");
	}
}

function updateCartUI() {
	const { totalItems, totalAmount } = getCartSummary();

	headerCartCount.textContent = totalItems;
	floatingCountText.textContent = `${totalItems} ${totalItems === 1 ? "item" : "itens"}`;
	floatingTotalText.textContent = formatBRL(totalAmount);

	floatingCartBar.classList.toggle("visible", totalItems > 0);
	checkoutWhatsappBtn.disabled = totalItems === 0;
}

function renderCartModal() {
	const { totalItems, totalAmount, entries } = getCartSummary();

	cartTotalValue.textContent = formatBRL(totalAmount);
	checkoutWhatsappBtn.disabled = totalItems === 0;
	customerFormBox.style.display = totalItems === 0 ? "none" : "flex";

	if (totalItems === 0) {
		cartItemsContainer.innerHTML = `<div class="cart-empty">Seu carrinho está vazio. Clique em "Comprar" em qualquer item para adicionar.</div>`;
		return;
	}

	cartItemsContainer.innerHTML = entries.map(({ product, qty, subtotal }) => `
		<div class="cart-item">
			<img src="${product.image || ""}" alt="${product.name}" />
			<div class="cart-item-info">
				<div class="cart-item-title">${product.name}</div>
				<div class="cart-item-subtotal">${formatBRL(product.price)} un. &bull; <strong>${formatBRL(subtotal)}</strong></div>
			</div>
			<div class="qty-controls">
				<button class="qty-btn" type="button" data-qty-id="${product.id}" data-delta="-1" aria-label="Diminuir quantidade">
					<i class="iconoir-minus"></i>
				</button>
				<span class="qty-val">${qty}</span>
				<button class="qty-btn" type="button" data-qty-id="${product.id}" data-delta="1" aria-label="Aumentar quantidade">
					<i class="iconoir-plus"></i>
				</button>
				<button class="btn-remove" type="button" data-remove-id="${product.id}">Remover</button>
			</div>
		</div>
	`).join("");
}

function openCartModal() {
	renderCartModal();
	if (typeof cartDialog.showModal === "function") {
		cartDialog.showModal();
	}
}

function sendOrderToWhatsApp() {
	const { totalItems, totalAmount, entries } = getCartSummary();
	if (totalItems === 0) return;

	const lines = [
		"Olá! Gostaria de fazer o seguinte pedido:",
		""
	];

	entries.forEach(({ product, qty, subtotal }) => {
		lines.push(`• ${qty}x ${product.name} — ${formatBRL(subtotal)}`);
	});

	lines.push("");
	lines.push(`*Total: ${formatBRL(totalAmount)}*`);

	const name = customerNameInput.value.trim();
	if (name) {
		lines.push(`Nome: ${name}`);
	}

	if (resolvedAddress) {
		const numberPart = addressNumberInput.value.trim();
		const complementPart = addressComplementInput.value.trim();
		const streetWithNumber = numberPart
			? `${resolvedAddress.street}, nº ${numberPart}`
			: resolvedAddress.street;
		const complementText = complementPart ? ` (${complementPart})` : "";
		const cityUf = [resolvedAddress.city, resolvedAddress.state].filter(Boolean).join(" - ");

		lines.push(`CEP: ${resolvedAddress.cep}`);
		lines.push(`Endereço: ${streetWithNumber}${complementText} — ${resolvedAddress.neighborhood}${cityUf ? `, ${cityUf}` : ""}`);
	} else if (cepInput.value.trim()) {
		lines.push(`CEP informado: ${cepInput.value.trim()}`);
	}

	const message = encodeURIComponent(lines.join("\n"));
	const url = `https://wa.me/${whatsappNumber}?text=${message}`;
	window.open(url, "_blank", "noopener,noreferrer");
}

async function loadStoreAndProducts() {
	const lojaId = getStoreId();
	whatsappNumber = DEFAULT_WHATSAPP_NUMBER;
	renderCatalog(true);

	try {
		const lojaSnap = await getDoc(doc(db, "lojas", lojaId));
		if (lojaSnap.exists()) {
			const lojaData = lojaSnap.data();
			if (lojaData.nome && storeNameEl) {
				storeNameEl.textContent = lojaData.nome;
				document.title = `Catálogo — ${lojaData.nome}`;
			}
			if (lojaData.bannerTitulo && storeBannerTitle) {
				storeBannerTitle.textContent = lojaData.bannerTitulo;
			}
			if (lojaData.bannerDescricao && storeBannerDesc) {
				storeBannerDesc.textContent = lojaData.bannerDescricao;
			}
			const storePhone = normalizeWhatsAppNumber(lojaData.whatsapp);
			if (storePhone) {
				whatsappNumber = storePhone;
			}
		}

		const snap = await getDocs(collection(db, "lojas", lojaId, "produtos"));
		products = snap.docs.map((docSnap) => {
			const data = docSnap.data();
			return {
				id: data.id || docSnap.id,
				name: data.name || "Sem título",
				category: normalizeCategory(data.category),
				price: Number(data.price ?? 0),
				inStock: Boolean(data.inStock),
				longDesc: data.longDesc || "",
				image: data.image || ""
			};
		});

		renderCategoryChips();
		renderCatalog(false);
		updateCartUI();
	} catch (err) {
		console.error("Erro ao carregar loja/produtos do Firestore:", err);
		renderCatalog(false, "Não foi possível carregar os produtos desta loja no momento.");
	}
}

// Eventos do CEP
cepInput.addEventListener("input", (event) => {
	const masked = formatCepMask(event.target.value);
	event.target.value = masked;
	const digits = masked.replace(/\D/g, "");

	if (digits.length < 8) {
		lastFetchedCep = "";
		resetAddressFields(false);
		return;
	}

	lookupCep(digits);
});

// Eventos da busca
searchInput.addEventListener("input", (event) => {
	searchQuery = event.target.value;
	clearSearchBtn.classList.toggle("visible", searchQuery.length > 0);
	renderCatalog();
});

clearSearchBtn.addEventListener("click", () => {
	searchInput.value = "";
	searchQuery = "";
	clearSearchBtn.classList.remove("visible");
	searchInput.focus();
	renderCatalog();
});

// Eventos dos chips
chipsBar.addEventListener("click", (event) => {
	const chip = event.target.closest(".chip[data-category]");
	if (!chip) return;

	selectedCategory = chip.dataset.category;
	chipsBar.querySelectorAll(".chip").forEach((btn) => {
		btn.classList.toggle("active", btn === chip);
	});
	renderCatalog();
});

// Eventos da grade de produtos
catalogGrid.addEventListener("click", (event) => {
	const favBtn = event.target.closest("[data-fav-id]");
	if (favBtn) {
		event.stopPropagation();
		toggleFavorite(favBtn.dataset.favId);
		return;
	}

	const notifyBtn = event.target.closest("[data-notify-id]");
	if (notifyBtn) {
		event.stopPropagation();
		prepareStockAlertWhatsApp(notifyBtn.dataset.notifyId);
		return;
	}

	const buyBtn = event.target.closest("[data-buy-id]");
	if (buyBtn) {
		event.stopPropagation();
		changeQty(buyBtn.dataset.buyId, 1);
		return;
	}

	const stepBtn = event.target.closest("[data-step-id]");
	if (stepBtn) {
		event.stopPropagation();
		changeQty(stepBtn.dataset.stepId, Number(stepBtn.dataset.delta));
		return;
	}

	const card = event.target.closest(".card[data-id]");
	if (card) {
		openProductDetails(card.dataset.id);
	}
});

catalogGrid.addEventListener("keydown", (event) => {
	if (event.key === "Enter" || event.key === " ") {
		const card = event.target.closest(".card[data-id]");
		if (card) {
			event.preventDefault();
			openProductDetails(card.dataset.id);
		}
	}
});

// Eventos do modal de detalhes
document.getElementById("closeProductDialog").addEventListener("click", () => productDialog.close());
document.getElementById("cancelProductDialog").addEventListener("click", () => productDialog.close());

dialogActionSlot.addEventListener("click", (event) => {
	const notifyBtn = event.target.closest("[data-notify-id]");
	if (notifyBtn) {
		prepareStockAlertWhatsApp(notifyBtn.dataset.notifyId);
	}
});

// Eventos do carrinho
document.getElementById("openCartBtn").addEventListener("click", openCartModal);
document.getElementById("floatingCheckoutBtn").addEventListener("click", openCartModal);
document.getElementById("closeCartDialog").addEventListener("click", () => cartDialog.close());
checkoutWhatsappBtn.addEventListener("click", sendOrderToWhatsApp);

cartItemsContainer.addEventListener("click", (event) => {
	const qtyBtn = event.target.closest("[data-qty-id]");
	if (qtyBtn) {
		changeQty(qtyBtn.dataset.qtyId, Number(qtyBtn.dataset.delta));
		return;
	}

	const removeBtn = event.target.closest("[data-remove-id]");
	if (removeBtn) {
		removeItem(removeBtn.dataset.removeId);
	}
});

// Fecha diálogo ao clicar no backdrop
[productDialog, cartDialog].forEach((dlg) => {
	dlg.addEventListener("click", (event) => {
		if (event.target === dlg) {
			dlg.close();
		}
	});
});

loadStoreAndProducts();