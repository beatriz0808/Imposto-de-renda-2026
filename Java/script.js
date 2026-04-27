// ============================================================
//  Calculadora IRRF 2026 — Lei 15.270/2025
//  Fluxo: Bruto → INSS → Base → IRRF tabela → Redutor → Líquido
// ============================================================

// ── Tabela INSS 2026 (progressiva) ──────────────────────────
const FAIXAS_INSS = [
  { limite: 1621.00, aliquota: 0.075 },
  { limite: 2902.84, aliquota: 0.09  },
  { limite: 4354.27, aliquota: 0.12  },
  { limite: 8520.33, aliquota: 0.14  },
];
const TETO_INSS = 8520.33;

// ── Tabela IRRF 2026 ─────────────────────────────────────────
const FAIXAS_IRRF = [
  { limite: 2428.80,  aliquota: 0,     deducao: 0      },
  { limite: 2826.65,  aliquota: 0.075, deducao: 182.16 },
  { limite: 3751.05,  aliquota: 0.15,  deducao: 394.16 },
  { limite: 4664.68,  aliquota: 0.225, deducao: 675.49 },
  { limite: Infinity, aliquota: 0.275, deducao: 908.73 },
];

const DEDUCAO_DEPENDENTE = 189.59;

// ── Utilitários ──────────────────────────────────────────────
const fmt = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (v) => (v * 100).toFixed(1).replace('.', ',') + '%';

// ── Avisos de validação ─────────────────────────────────────
function mostrarAviso(inputId, mensagem) {
  const input = document.getElementById(inputId);
  let aviso = document.getElementById('aviso-' + inputId);
  if (!aviso) {
    aviso = document.createElement('small');
    aviso.id = 'aviso-' + inputId;
    aviso.style.cssText = 'display:block;color:#99182a;margin-top:6px;font-size:12px;';
    input.parentNode.appendChild(aviso);
  }
  aviso.textContent = mensagem;
}

function limparAviso(inputId) {
  const aviso = document.getElementById('aviso-' + inputId);
  if (aviso) aviso.textContent = '';
}

// ── Passo 1: INSS sobre o salário bruto ─────────────────────
function calcularINSS(salario) {
  if (salario <= 0) return 0;
  const base = Math.min(salario, TETO_INSS);
  let inss = 0, anterior = 0;
  for (const faixa of FAIXAS_INSS) {
    if (base <= anterior) break;
    inss += (Math.min(base, faixa.limite) - anterior) * faixa.aliquota;
    anterior = faixa.limite;
  }
  return inss;
}

// ── Passo 2 e 3: IRRF sobre a base + Redutor Lei 15.270/2025 ─
// Regras:
//   - Base = salário bruto − INSS − deduções
//   - Se base <= 5.000: isento
//   - Se base entre 5.000 e 7.350: aplica tabela, depois subtrai
//     Redutor = 978,62 − (0,133145 × BASE)
//   - Se base > 7.350: aplica tabela normalmente, sem redutor
function calcularIRRF(baseCalculo) {
  if (baseCalculo <= 5000) return { imposto: 0, aliquota: 0 };

  let imposto = 0, aliquota = 0;
  for (const faixa of FAIXAS_IRRF) {
    if (baseCalculo <= faixa.limite) {
      imposto  = Math.max(0, baseCalculo * faixa.aliquota - faixa.deducao);
      aliquota = faixa.aliquota;
      break;
    }
  }

  // Redutor gradual — faixa e fórmula ambos sobre a BASE
  if (baseCalculo > 5000 && baseCalculo <= 7350) {
    const redutor = 978.62 - (0.133145 * baseCalculo);
    if (redutor > 0) {
      imposto = Math.max(0, imposto - redutor);
    }
  }

  return { imposto, aliquota };
}

// ── Gráfico pizza (SVG puro) ─────────────────────────────────
function gerarPizza(fatias) {
  const total = fatias.reduce((s, f) => s + f.valor, 0);
  if (total <= 0) return '';

  const cx = 85, cy = 85, r = 72;
  let paths = '', ang = -Math.PI / 2;

  fatias.forEach(f => {
    if (f.valor <= 0) return;
    const delta = (f.valor / total) * 2 * Math.PI;
    const end = ang + delta;
    const x1 = cx + r * Math.cos(ang), y1 = cy + r * Math.sin(ang);
    const x2 = cx + r * Math.cos(end), y2 = cy + r * Math.sin(end);
    paths += `<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${delta > Math.PI ? 1 : 0},1 ${x2.toFixed(1)},${y2.toFixed(1)} Z"
      fill="${f.cor}" stroke="#fbf3e8" stroke-width="3"/>`;
    ang = end;
  });

  const centro = `
    <circle cx="${cx}" cy="${cy}" r="32" fill="#fff"/>
    <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="9" fill="#b07a88" font-family="Syne,sans-serif">Líquido</text>
    <text x="${cx}" y="${cy + 11}" text-anchor="middle" font-size="11" fill="#1e7a3e" font-weight="700" font-family="DM Mono,monospace">${pct(fatias[0].valor / total)}</text>`;

  const legenda = fatias.filter(f => f.valor > 0).map((f, i) => {
    const y = 18 + i * 28;
    const isIRRF = f.label === 'IRRF';
    return `
      <rect x="0" y="${y - 11}" width="13" height="13" rx="3" fill="${f.cor}"/>
      <text x="20" y="${y}" font-size="12" fill="${isIRRF ? '#e05c1a' : '#6b3040'}" font-family="Syne,sans-serif" font-weight="${isIRRF ? '700' : '500'}">${f.label}${isIRRF ? ' ' : ''}</text>
      <text x="20" y="${y + 14}" font-size="${isIRRF ? '12' : '11'}" fill="${isIRRF ? '#e05c1a' : '#b07a88'}" font-family="DM Mono,monospace" font-weight="${isIRRF ? '700' : '400'}">${fmt(f.valor)} · ${pct(f.valor / total)}</text>`;
  }).join('');

  return `<svg viewBox="0 0 420 185" xmlns="http://www.w3.org/2000/svg"
    style="width:100%;max-width:440px;display:block;margin:10px auto 0;">
    ${paths}${centro}
    <g transform="translate(185,10)">${legenda}</g>
  </svg>`;
}

// ── Renderiza resultado ──────────────────────────────────────
function renderizarResultado({ salario, inss, deducaoExtra, nomeDeducao, baseIRRF, irrf, aliquota, liquido }) {
  const card = document.querySelector('.card:last-of-type');
  const efetiva = salario > 0 ? irrf / salario : 0;

  const pizza = gerarPizza([
    { valor: liquido,      cor: '#2d9e5f', label: 'Salário Líquido' },
    { valor: inss,         cor: '#99182a', label: 'INSS' },
    { valor: irrf,         cor: '#e05c1a', label: 'IRRF' },
    { valor: deducaoExtra, cor: '#6b3040', label: nomeDeducao },
  ]);

  const msgIsencao = irrf === 0
    ? `<div style="background:#edf7f1;border-radius:10px;padding:12px 16px;margin-bottom:14px;font-size:13px;color:#1e7a3e;font-weight:600;">
        Isento de IRRF — sua base de cálculo está dentro da faixa de isenção (até R$ 5.000,00 pela Lei 15.270/2025).
       </div>` : '';

  card.innerHTML = `
    <p class="titulo">RESULTADO</p>
    ${msgIsencao}
    <p class="res-secao">Composição do salário</p>
    <div class="res-grid">
      <div class="res-linha">
        <span class="res-label">Salário bruto</span>
        <span class="res-val">${fmt(salario)}</span>
      </div>
      <hr class="res-div">
      <div class="res-linha">
        <span class="res-label">(-) INSS retido</span>
        <span class="res-val vermelho">${fmt(inss)}</span>
      </div>
      ${deducaoExtra > 0 ? `
      <div class="res-linha">
        <span class="res-label">(-) ${nomeDeducao}</span>
        <span class="res-val vermelho">${fmt(deducaoExtra)}</span>
      </div>` : ''}
    </div>

    <p class="res-secao" style="margin-top:16px;">Cálculo do IRRF</p>
    <div class="res-grid">
      <div class="res-linha res-destaque">
        <span class="res-label">Base de cálculo</span>
        <span class="res-val">${fmt(baseIRRF)}</span>
      </div>
      <div class="res-linha">
        <span class="res-label">Dedução aplicada</span>
        <span class="res-val">${nomeDeducao}</span>
      </div>
      <div class="res-linha">
        <span class="res-label">Alíquota nominal</span>
        <span class="res-val">${pct(aliquota)}</span>
      </div>
      <hr class="res-div">
      <div class="res-linha">
        <span class="res-label">(-) IRRF retido</span>
        <span class="res-val vermelho">${fmt(irrf)}</span>
      </div>
      <div class="res-linha">
        <span class="res-label">Alíquota efetiva (real)</span>
        <span class="res-val">${pct(efetiva)}</span>
      </div>
    </div>

    <div class="res-liquido">
      <span class="res-label" style="font-size:14px;font-weight:700;color:#1e7a3e;">Salário líquido</span>
      <span class="res-val verde">${fmt(liquido)}</span>
    </div>

    <p class="res-secao" style="margin-top:22px;">Distribuição do salário</p>
    ${pizza}
  `;
}

// ── Configura toggle ─────────────────────────────────────────
function configurarToggle() {
  const card = document.querySelector('.card:nth-of-type(2)');
  card.innerHTML = `
    <p class="titulo">DEDUÇÕES</p>
    <div class="toggle-grupo">
      <button class="toggle-btn ativo" data-tipo="dependente">Dependentes</button>
      <button class="toggle-btn" data-tipo="pensao">Pensão Alimentícia</button>
    </div>
    <div id="campo-dependente" class="campo">
      <label for="ndep">Número de dependentes</label>
      <input type="number" id="ndep" min="0" max="5" value="0">
      <small>Dedução de R$ 189,59 por dependente por mês (Lei 9.250/95).</small>
    </div>
    <div id="campo-pensao" class="campo" style="display:none;">
      <label for="pensao">Pensão alimentícia judicial (R$)</label>
      <input type="number" id="pensao" min="0" step="0.01" value="0">
      <small>Dedução integral do valor pago por decisão judicial ou acordo homologado.</small>
    </div>
  `;

  card.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      card.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('ativo'));
      btn.classList.add('ativo');
      const tipo = btn.dataset.tipo;
      document.getElementById('campo-dependente').style.display = tipo === 'dependente' ? '' : 'none';
      document.getElementById('campo-pensao').style.display     = tipo === 'pensao'     ? '' : 'none';
      if (tipo === 'dependente') document.getElementById('pensao').value = 0;
      else                       document.getElementById('ndep').value   = 0;
    });
  });
}

// ── Botão calcular ───────────────────────────────────────────
function inserirBotao() {
  const cardResultado = document.querySelector('.card:last-of-type');
  const btn = document.createElement('button');
  btn.id = 'btn-calcular';
  btn.textContent = 'Calcular';
  btn.style.cssText = `
    display:block;width:100%;padding:14px;
    background:#99182a;color:#fff;
    border:none;border-radius:12px;
    font-family:'Syne',sans-serif;font-size:15px;font-weight:700;
    cursor:pointer;margin-bottom:16px;transition:background 0.2s;
  `;
  btn.addEventListener('mouseover', () => btn.style.background = '#7a1222');
  btn.addEventListener('mouseout',  () => btn.style.background = '#99182a');
  btn.addEventListener('click', calcular);
  cardResultado.before(btn);
}

// ── Calcula e exibe ──────────────────────────────────────────
function calcular() {
  const salario = parseFloat(document.getElementById('salario').value) || 0;
  const ndep    = parseInt(document.getElementById('ndep').value)      || 0;
  const pensao  = parseFloat(document.getElementById('pensao').value)  || 0;

  if (salario <= 0) {
    document.querySelector('.card:last-of-type').innerHTML = `
      <p class="titulo">RESULTADO</p>
      <p class="detalhe">Preencha os campos acima para calcular o resultado.</p>`;
    return;
  }

  // Trava dependentes: máximo 5
  if (ndep > 5) {
    document.getElementById('ndep').value = 5;
    mostrarAviso('ndep', 'Máximo de 5 dependentes permitido. Valor ajustado.');
  } else {
    limparAviso('ndep');
  }

  // Trava pensão: não pode ultrapassar o salário bruto
  const pensaoLimitada = Math.min(pensao, salario);
  if (pensao > salario) {
    document.getElementById('pensao').value = salario.toFixed(2);
    mostrarAviso('pensao', 'A pensão não pode ser maior que o salário bruto. Valor ajustado para ' + fmt(salario) + '.');
  } else {
    limparAviso('pensao');
  }

  const inss         = calcularINSS(salario);
  const deducaoExtra = ndep > 0 ? ndep * DEDUCAO_DEPENDENTE : pensaoLimitada;
  const nomeDeducao  = ndep > 0 ? `Dependentes (${ndep}x)` : 'Pensão alimentícia';
  const baseIRRF     = Math.max(0, salario - inss - deducaoExtra);

  const { imposto: irrf, aliquota } = calcularIRRF(baseIRRF);

  const liquido = salario - inss - irrf;

  renderizarResultado({ salario, inss, deducaoExtra, nomeDeducao, baseIRRF, irrf, aliquota, liquido });
}

// ── Inicialização ────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  configurarToggle();
  inserirBotao();
});