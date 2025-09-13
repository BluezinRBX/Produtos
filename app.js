// public/app.js
const $ = el => document.querySelector(el);
const $$ = el => document.querySelectorAll(el);

const authSection = $('#auth-section');
const dashboard = $('#dashboard-section');
const authMsg = $('#auth-msg');

const loginForm = $('#login-form');
const registerForm = $('#register-form');

const productForm = $('#product-form');
const prodId = $('#prod-id');
const prodName = $('#prod-name');
const prodCost = $('#prod-cost');
const prodPrice = $('#prod-price');
const productMsg = $('#product-msg');

const searchInput = $('#search-input');
const searchBtn = $('#search-btn');
const clearSearch = $('#clear-search');
const searchResults = $('#search-results');

const reportList = $('#report-list');

const btnLogout = $('#btn-logout');
const btnReport = $('#btn-report');
const cancelEdit = $('#cancel-edit');

function showAuth(msg='') {
  authSection.classList.remove('hidden');
  dashboard.classList.add('hidden');
  authMsg.textContent = msg;
}

function showDashboard() {
  authSection.classList.add('hidden');
  dashboard.classList.remove('hidden');
  authMsg.textContent = '';
  loadReport();
}

async function api(path, opts = {}) {
  const res = await fetch(path, opts);
  if (res.status === 401) {
    showAuth('Faça login novamente.');
    throw new Error('unauthorized');
  }
  return res.json();
}

// login
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(loginForm);
  const body = { username: form.get('username'), password: form.get('password') };
  try {
    const r = await api('/api/login', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) });
    if (r.ok) showDashboard();
    else authMsg.textContent = r.error || 'Erro';
  } catch (err) {
    console.error(err);
  }
});

// register
registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(registerForm);
  const body = { username: form.get('username'), password: form.get('password') };
  try {
    const r = await api('/api/register', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) });
    if (r.ok) {
      showDashboard();
    } else authMsg.textContent = r.error || 'Erro no cadastro';
  } catch (err) {
    console.error(err);
  }
});

// add / edit product
productForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = prodId.value;
  const payload = {
    name: prodName.value.trim(),
    cost: Number(prodCost.value),
    price: Number(prodPrice.value)
  };
  try {
    if (id) {
      const r = await api(`/api/products/${id}`, { method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload) });
      if (r.ok) {
        productMsg.textContent = 'Atualizado com sucesso.';
        resetProductForm();
        loadReport();
      } else productMsg.textContent = r.error;
    } else {
      const r = await api('/api/products', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload) });
      if (r.ok) {
        productMsg.textContent = 'Produto criado.';
        resetProductForm();
        loadReport();
      } else productMsg.textContent = r.error;
    }
  } catch (err) {
    console.error(err);
  }
});

function resetProductForm() {
  prodId.value = '';
  prodName.value = '';
  prodCost.value = '';
  prodPrice.value = '';
  productMsg.textContent = '';
}

// search
searchBtn.addEventListener('click', async () => {
  await doSearch();
});
clearSearch.addEventListener('click', () => {
  searchInput.value = '';
  searchResults.innerHTML = 'Sem pesquisa ainda.';
});

async function doSearch() {
  const q = searchInput.value.trim();
  if (!q) {
    searchResults.innerHTML = '<em>Digite algo para pesquisar</em>';
    return;
  }
  try {
    const rows = await api(`/api/search?q=${encodeURIComponent(q)}`);
    if (!rows || rows.length === 0) {
      searchResults.innerHTML = '<em>Nenhum produto encontrado.</em>';
      return;
    }
    searchResults.innerHTML = makeTable(rows, true);
  } catch (err) {
    console.error(err);
  }
}

function makeTable(rows, includeActions=false) {
  const head = `<table class="table"><thead><tr><th>Nome</th><th>Custo</th><th>Venda</th>${includeActions?'<th>Ações</th>':''}</tr></thead>`;
  const body = rows.map(r => {
    const actions = includeActions ? `<td>
      <button class="btn-small" data-edit='${r.id}'>Editar</button>
      <button class="btn-small danger" data-delete='${r.id}'>Excluir</button>
    </td>` : '';
    return `<tr>
      <td>${escapeHtml(r.name)}</td>
      <td>R$ ${Number(r.cost).toFixed(2)}</td>
      <td>R$ ${Number(r.price).toFixed(2)}</td>
      ${actions}
    </tr>`;
  }).join('');
  return head + `<tbody>${body}</tbody></table>`;
}

function escapeHtml(s) {
  return (s+'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;"}[c]));
}

// load report
async function loadReport() {
  try {
    const rows = await api('/api/report');
    if (!rows || rows.length === 0) {
      reportList.innerHTML = '<em>Nenhum produto cadastrado.</em>';
      return;
    }
    reportList.innerHTML = makeTable(rows, true);
    $$('.btn-small').forEach(btn => {
      if (btn.dataset.edit) btn.addEventListener('click', () => startEdit(btn.dataset.edit));
      if (btn.dataset.delete) btn.addEventListener('click', () => doDelete(btn.dataset.delete));
    });
  } catch (err) {
    console.error(err);
  }
}

async function startEdit(id) {
  try {
    const rows = await api('/api/products');
    const p = rows.find(r => String(r.id) === String(id));
    if (!p) return alert('Produto não encontrado');
    prodId.value = p.id;
    prodName.value = p.name;
    prodCost.value = p.cost;
    prodPrice.value = p.price;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    console.error(err);
  }
}

async function doDelete(id) {
  if (!confirm('Confirma exclusão?')) return;
  try {
    const r = await api(`/api/products/${id}`, { method: 'DELETE' });
    if (r.ok) loadReport();
    else alert(r.error || 'Erro ao deletar');
  } catch (err) {
    console.error(err);
  }
}

// logout
btnLogout && btnLogout.addEventListener('click', async () => {
  await api('/api/logout', { method: 'POST' });
  showAuth();
});

// report button
btnReport && btnReport.addEventListener('click', loadReport);

// cancel edit
cancelEdit && cancelEdit.addEventListener('click', resetProductForm);

// auto-check session
(async function init() {
  try {
    const r = await fetch('/api/report');
    if (r.status === 200) {
      showDashboard();
    } else {
      showAuth();
    }
  } catch (err) {
    showAuth();
  }
})();
