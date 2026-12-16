/* Palco Karaokê — protótipo. Tudo roda no navegador.
   Contas e pagamentos são SIMULADOS (guardados só neste navegador).
   Pedidos pelo celular usam PeerJS (conexão direta entre aparelhos). */
{
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const app = $('#app');
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
function aviso(msg) { const a = $('#aviso'); a.textContent = msg; a.classList.add('on'); clearTimeout(aviso.t); aviso.t = setTimeout(() => a.classList.remove('on'), 3200); }
const decode = s => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };

/* ---------- Pacotes ---------- */
const RECURSOS = {
  busca: 'Busca de karaokês no YouTube',
  fila: 'Fila de músicas',
  qr: 'Pedidos pelo celular via QR Code',
  nota: 'Nota no fim de cada música',
  publico: 'Tela do público (2ª TV)',
  marca: 'Seu logo e suas cores',
  foto: 'Foto do cantor na tela',
  ranking: 'Ranking de notas da noite',
  limite: 'Limite de músicas por pessoa',
  torneio: 'Modo torneio com pódio',
  maisCantadas: 'Ranking das mais cantadas',
  resumo: 'Resumo da festa',
  dueto: 'Modo dueto (nota pelo celular de cada cantor)',
  duetoLivre: 'Dueto liberado para todos os clientes, sem conta',
  temas: 'Temas: festa da firma, aniversário e casamento'
};
const TEMAS = {
  padrao: { nome: 'Festa normal' },
  firma: { nome: 'Festa da firma', campo: 'Nome da empresa', exemplo: 'Ex.: Padaria Pão Quente', titulo: n => `Confraternização ${n || 'da firma'}`, frases: ['Promoção garantida!', 'Merece um aumento!', 'O RH aprovou a coragem!'] },
  aniversario: { nome: 'Aniversário', campo: 'Nome do aniversariante', exemplo: 'Ex.: Joana', titulo: n => `Parabéns, ${n || 'aniversariante'}!`, frases: ['Melhor presente da festa!', 'O aniversariante amou!', 'Valeu pela homenagem!'] },
  casamento: { nome: 'Casamento', campo: 'Nome dos noivos', exemplo: 'Ex.: Ana e Pedro', titulo: n => `Casamento de ${n || 'os noivos'}`, frases: ['Os noivos se emocionaram!', 'Digno da valsa!', 'Valeu pela coragem!'] }
};
const temaAtual = () => { const c = cfg(); return tem('temas') && TEMAS[c.tema] && c.tema !== 'padrao' ? c.tema : null; };
const setoresFirma = () => temaAtual() === 'firma' ? String(cfg().setores || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 20) : [];
const PACOTES = {
  prata:    { nome: 'Microfone Desodorante', preco: 37, cheio: 37, recursos: ['busca','fila','qr','nota','publico','marca','foto'] },
  ouro:     { nome: 'Microfone de Fio', preco: 57, recursos: ['busca','fila','qr','nota','publico','marca','foto','ranking','limite'] },
  diamante: { nome: 'Microfone sem Fio', preco: 77, recursos: Object.keys(RECURSOS).filter(r => r !== 'duetoLivre') },
  auditorio: { nome: 'Microfone de Auditório', preco: 79, mensal: true, recursos: Object.keys(RECURSOS) }
};
const ordem = ['prata','ouro','diamante'];
/* Promoção de fim de ano: Desodorante de R$ 37 por R$ 23 até 31/12/2026 (horário de Brasília). Volta sozinha ao preço cheio. */
const PROMO = Date.now() < Date.parse('2027-01-01T03:00:00Z');
if (PROMO) PACOTES.prata.preco = 23;
const precoCheio = p => PACOTES[p].cheio || PACOTES[p].preco;
const precoHTML = p => PACOTES[p].preco < precoCheio(p) ? `<s class="de">R$ ${precoCheio(p)}</s> R$ ${PACOTES[p].preco}` : `R$ ${PACOTES[p].preco}`;
/* ---------- Teste grátis (10 minutos, sem cadastro, uma vez por navegador) ---------- */
const TESTE_MIN = 10;
const MUSICAS_TESTE = [
  ['tfhwXKd1W_o','Evidências','Chitãozinho & Xororó'], ['paEuuY8hyXs','Garçom','Reginaldo Rossi'],
  ['AbrHOFCLGwM','Fio de Cabelo','Chitãozinho & Xororó'], ['6dATAlSJiNs','Temporal de Amor','Leandro & Leonardo'],
  ['ZN_o9FgJeZ4','Pense em Mim','Leandro & Leonardo'], ['udkVPeZhUII','Dona Maria','Thiago Brava e Jorge'],
  ['bTQra9RZez8','Ai Se Eu Te Pego','Michel Teló'], ['5GjxD9-t_0I','Sorte Grande','Ivete Sangalo'],
  ['_lteCLtnPdM','Festa no Apê','Latino'], ['HycjqQvu7pM','Pais e Filhos','Legião Urbana'],
  ['oPEsF8Rj0w8','Tempo Perdido','Legião Urbana'], ['j3ddfgRtBCY','Exagerado','Cazuza'],
  ['3Wp7NTVyyN4','Ainda Bem','Marisa Monte'], ['L2_DYOwdu8c','Andança','Beth Carvalho'],
  ['Cm4_fJl6-14','Eu Sei Que Vou Te Amar','Tom Jobim e Vinicius'], ['HO8AZPOrJqQ','Asa Branca','Luiz Gonzaga'],
  ['smu-0V7E7wI','Shallow','Lady Gaga e Bradley Cooper'], ['FmAm-aMMW30','Parabéns pra Você','Axé']
].map(([id, nome, artista]) => ({ id, titulo: `${nome} - ${artista}`, canal: 'Música do teste grátis' }));
const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const testeInfo = () => ls.get('pk_teste', null);
const testeResta = () => { const t = testeInfo(); return t ? Math.max(0, t.inicio + TESTE_MIN * 60000 - Date.now()) : 0; };
const emTeste = () => !(REAL ? U?.pacote : ls.get('pk_sessao', null)) && testeResta() > 0;
const pacoteMin = r => [...ordem, 'auditorio'].find(p => PACOTES[p].recursos.includes(r));

/* ---------- Contas ----------
   Com config.js preenchido, usa o servidor (Supabase). Sem ele, roda em modo demonstração (tudo no navegador). */
const CONF = window.PK_CONFIG || {};
const REAL = !!(CONF.url && CONF.chave && window.supabase);
const sb = REAL ? supabase.createClient(CONF.url, CONF.chave) : null;
async function hash(s) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2,'0')).join(''); }
  catch { return 'x' + s.length + s; }
}
const contas = () => ls.get('pk_contas', {});
let U = null; /* { email, pacote, id } no modo real */
const usuario = () => {
  if (emTeste()) return { email: 'Teste grátis', pacote: 'diamante', teste: true };
  if (REAL) return U && U.pacote ? U : null;
  const e = ls.get('pk_sessao', null); return e ? contas()[e] : null;
};
const tem = r => { const u = usuario(); return !!u && PACOTES[u.pacote].recursos.includes(r); };
async function carregaUsuario() {
  if (!REAL) return;
  const { data } = await sb.auth.getSession();
  const s = data.session;
  if (!s) { U = null; return; }
  const { data: lic } = await sb.from('licencas').select('pacote, mensal_ate, mp_assinatura').eq('user_id', s.user.id).maybeSingle();
  const { data: adm } = await sb.from('admins').select('user_id').eq('user_id', s.user.id).maybeSingle();
  let ate = lic?.mensal_ate ? new Date(lic.mensal_ate).getTime() : 0;
  /* Assinatura perto de vencer: pergunta ao Mercado Pago se a mensalidade foi paga. */
  if (lic?.mp_assinatura && ate < Date.now() + 2 * 864e5) { const r = await chama('assinatura', {}); if (r?.mensal_ate) ate = new Date(r.mensal_ate).getTime(); }
  const mensal = ate > Date.now();
  U = { id: s.user.id, email: s.user.email, pacote: mensal ? 'auditorio' : (lic?.pacote || null), base: lic?.pacote || null, mensalAte: mensal ? ate : null, admin: !!adm };
}
async function sair() { if (REAL) { await sb.auth.signOut(); U = null; } else ls.set('pk_sessao', null); location.hash = '#inicio'; rota(); }
async function chama(fn, corpo) {
  const { data, error } = await sb.functions.invoke(fn, { body: corpo });
  if (error) { let d = null; try { d = await error.context.json(); } catch {} return d || { erro: 'Falha de conexão. Tente de novo.' }; }
  return data;
}

/* ---------- Roteamento ---------- */
const qs = () => new URLSearchParams(location.search);
/* Pixel da Meta (anúncios). Só liga quando config.js tem o número do Pixel; nunca no celular do convidado. */
function ligaPixel() {
  const id = CONF.pixel; if (!id || window.fbq || qs().get('sala')) return;
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', String(id)); fbq('track', 'PageView');
}
const pixel = (ev, dados) => { try { window.fbq?.('track', ev, dados); } catch {} };
function rota() {
  if (qs().get('sala')) return telaCelular(qs().get('sala'));
  if (qs().get('pedido')) return telaAtivar(qs().get('pedido'), qs().get('t'), qs().get('r'));
  const h = location.hash.slice(1) || 'inicio';
  if (h === 'teste') return telaTeste();
  if (h === 'entrar') return telaEntrar();
  if (h === 'nova-senha') return telaNovaSenha();
  if (h.startsWith('comprar')) return telaComprar(h.split('-')[1] || 'ouro');
  if (h === 'festa') return usuario() ? telaFesta() : (location.hash = REAL && U && !U.pacote ? '#inicio' : '#entrar');
  if (h === 'publico') return telaPublico();
  if (h === 'painel') return REAL && U?.admin ? telaPainel() : (location.hash = '#entrar');
  return telaInicio();
}
window.addEventListener('hashchange', () => { if (!qs().get('sala') && !qs().get('pedido')) rota(); });
sb?.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') location.hash = '#nova-senha'; });

/* ---------- Marca ---------- */
const cfg = () => ls.get('pk_cfg', { nomeFesta: '', cor: '#ff5a5f', logo: '', chave: '', limite: 0 });
function aplicaMarca() {
  const c = cfg();
  document.documentElement.style.setProperty('--cor', (tem('marca') && c.cor) || '#ff5a5f');
}
const mic = `<svg class="mic" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="var(--cor)"/><rect x="15" y="8" width="10" height="16" rx="5" fill="#fff"/><path d="M11 20a9 9 0 0 0 18 0M20 29v5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;
function marca() {
  const c = cfg();
  if (tem('marca') && c.logo) return `<a class="marca" href="#inicio"><img src="${esc(c.logo)}" alt="">${esc(c.nomeFesta || 'Palco Karaokê')}</a>`;
  return `<a class="marca" href="#inicio">${mic}${esc((tem('marca') && c.nomeFesta) || 'Palco Karaokê')}</a>`;
}
function topo() {
  const u = usuario();
  if (u?.teste) return `<header class="topo">${marca()}<nav class="linha"><span class="tag cor" id="relogio">Teste grátis</span><a class="btn" href="#inicio" data-ir="pacotes">Comprar</a></nav></header>`;
  return `<header class="topo">${marca()}<nav class="linha">${u
    ? `${REAL && U?.admin ? '<a class="btn sec" href="#painel">Painel</a>' : ''}<span class="tag cor">Pacote ${PACOTES[u.pacote].nome}</span><a class="btn" href="#festa">Abrir festa</a><button class="fant" id="sair">Sair</button>`
    : `<a class="btn sec" href="#entrar">Entrar</a><a class="btn" href="#inicio" data-ir="pacotes">Comprar</a>`}</nav></header>`;
}
function ligaTopo() {
  $('#sair')?.addEventListener('click', sair);
  document.querySelectorAll('[data-ir]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); if (location.hash !== '#inicio' && location.hash) { location.hash = '#inicio'; setTimeout(() => $('#' + a.dataset.ir)?.scrollIntoView({behavior:'smooth'}), 50); } else $('#' + a.dataset.ir)?.scrollIntoView({behavior:'smooth'}); }));
}

/* ---------- Vitrine ---------- */
const CONTATO = 'palcokaraokebr@gmail.com';
const FAQ = [
  ['Posso testar antes de comprar?', `Pode. Clique em "Testar grátis" e use a festa completa por ${TESTE_MIN} minutos, sem cadastro e sem cartão, com uma lista de músicas conhecidas. Comprando, você busca qualquer música do YouTube.`],
  ['Preciso instalar alguma coisa?', 'Não. O Palco Karaokê abre no navegador. Na TV ou no computador você entra com a sua conta; os convidados só leem o QR Code com a câmera do celular.'],
  ['As músicas estão incluídas?', 'O programa toca os vídeos de karaokê que já existem no YouTube, que tem milhares de opções em todos os estilos. O Palco Karaokê não vende nem distribui músicas.'],
  ['Precisa de internet?', 'Sim. Como as músicas vêm do YouTube, a TV ou o computador precisa estar conectado durante a festa.'],
  ['É pagamento único ou mensalidade?', 'Pagamento único. Você paga uma vez e usa sempre que quiser, em quantas festas quiser.'],
  ['Posso usar em mais de uma TV?', 'Cada licença funciona em uma TV por vez. Se abrir em outra tela, a primeira pausa e pergunta onde você quer continuar.'],
  ['Tem tema para festa da firma, aniversário ou casamento?', 'Tem, no Microfone sem Fio e no Microfone de Auditório. Na festa da firma, cada convidado escolhe o setor no celular e aparece o ranking por setor. No aniversário tem o botão de cantar parabéns, e no casamento a tela homenageia os noivos.'],
  ['Como funciona o plano mensal?', 'O Microfone de Auditório é para bares, restaurantes e DJs: R$ 79 por mês no cartão, com tudo do Microfone sem Fio e o dueto liberado para os clientes da casa, sem conta: 10 celulares por mês incluídos e mais 10 por R$ 5 quando precisar. A cobrança se repete sozinha e você cancela quando quiser pela sua conta do Mercado Pago ou pelo e-mail ' + CONTATO + '.'],
  ['Como funciona o modo dueto?', 'Está no Microfone sem Fio. Cada cantor abre o QR Code no próprio celular, entra com a sua conta e liga o microfone do celular. O celular fica perto de quem canta e só escuta a voz para dar a nota; o som não sai nele. Cada cantor precisa ter a própria conta com o Microfone sem Fio. No plano mensal para bares, o dueto é liberado para os clientes da casa (10 celulares por mês, mais 10 por R$ 5).'],
  ['Como funciona a nota do cantor?', 'No fim de cada música aparece uma nota na tela para animar a festa. Com um microfone ligado no computador, a nota mede a voz de quem canta: se cantou a música toda, se ficou afinado e se teve energia. Sem microfone, a nota é só para animar a festa.'],
  ['Posso trocar de pacote depois?', 'Pode. Entre na sua conta e escolha um pacote maior: você paga só a diferença.'],
  ['Como recebo o acesso?', 'Assim que o pagamento é aprovado (no Pix leva segundos), você cria a sua senha na mesma hora e já pode usar.'],
  ['E se eu não gostar?', 'Você tem 7 dias de garantia. Mande um e-mail para ' + CONTATO + ' e devolvemos o valor.']
];

function telaInicio() {
  aplicaMarca();
  app.innerHTML = topo() + `
  <section class="band"><div class="wrap hero">
    <div>
      <h1>Sua festa vira um show de karaokê</h1>
      <p class="lead">Abra no navegador da TV ou do computador. Os convidados leem o QR Code e pedem a música pelo próprio celular, com fila, nota e ranking. Sem instalar nada.</p>
      ${PROMO ? `<p class="promo">Promoção de fim de ano: <b>de R$ ${precoCheio('prata')} por R$ ${PACOTES.prata.preco}</b> até 31/12</p>` : ''}
      <p class="preco-hero">A partir de <b>R$ ${PACOTES.prata.preco}</b>, pagamento único · garantia de 7 dias</p>
      <div class="linha"><a class="btn" href="#teste">Testar grátis por ${TESTE_MIN} minutos</a><a class="btn sec" href="#inicio" data-ir="pacotes">Ver pacotes</a></div>
      <p class="muted small" style="margin-top:10px">Sem cadastro e sem cartão. Melhor no computador ou na TV.</p>
    </div>
    <figure class="print"><img src="img/tela-festa.jpg" width="1482" height="678" alt="Tela da festa na TV: nota da cantora, QR Code para pedir música e a fila de cantores"></figure>
  </div></section>
  <section class="band" style="background:var(--bg2)"><div class="wrap">
    <h2>Veja como fica</h2>
    <div class="prints">
      <figure class="print cel"><img src="img/celular.jpg" width="558" height="678" alt="Celular do convidado: nome, busca da música e botão Quero cantar" loading="lazy"><figcaption>O convidado lê o QR Code, digita o nome e escolhe a música no próprio celular.</figcaption></figure>
      <div class="passos-lista">
        <p><b>Na TV</b> aparece o QR Code, a fila de quem vai cantar e o vídeo de karaokê com a letra.</p>
        <p><b>No fim de cada música</b> sai a nota do cantor, em letras grandes, e o ranking da noite vai se formando.</p>
        <p><b>Ninguém precisa baixar nada.</b> Funciona no navegador da TV, do computador e do celular.</p>
        <p><a class="btn" href="#teste">Testar grátis agora</a></p>
      </div>
    </div>
  </div></section>
  <section class="band"><div class="wrap">
    <h2>Como funciona</h2>
    <div class="passos">
      <div class="card" style="background:var(--bg2)"><b>1. Abra na TV</b>Entre com sua conta no navegador da TV ou do computador ligado nela.</div>
      <div class="card" style="background:var(--bg2)"><b>2. Convidados pedem</b>Cada um aponta a câmera do celular para o QR Code e escolhe a música.</div>
      <div class="card" style="background:var(--bg2)"><b>3. Soltem a voz</b>A fila anda sozinha, com nota no fim e ranking da noite.</div>
    </div>
  </div></section>
  <section class="band" id="pacotes"><div class="wrap">
    <h2>Pacotes</h2>
    <p class="muted">Ainda na dúvida? <a href="#teste">Teste grátis por ${TESTE_MIN} minutos</a> antes de comprar. Festas em casa: pagamento único. Bares e DJs: plano mensal. As músicas vêm do YouTube; o programa não vende músicas.</p>
    <div class="pacotes">${ordem.map((p, i) => {
      const k = PACOTES[p], ant = i ? PACOTES[ordem[i-1]].recursos : [];
      return `<div class="pacote ${p === 'ouro' ? 'destaque' : ''}">
        ${p === 'ouro' ? '<span class="tag cor" style="align-self:flex-start">Mais vendido</span>' : ''}
        ${p === 'prata' && PROMO ? '<span class="tag promo-tag" style="align-self:flex-start">Promoção de fim de ano até 31/12</span>' : ''}
        <h3>${k.nome}</h3><div class="preco">${precoHTML(p)}</div>
        <ul>${i ? `<li>Tudo do ${PACOTES[ordem[i-1]].nome}</li>` : ''}${k.recursos.filter(r => !ant.includes(r)).map(r => `<li class="${i ? 'novo' : ''}">${RECURSOS[r]}</li>`).join('')}</ul>
        <a class="btn ${p === 'ouro' ? '' : 'sec'}" href="#comprar-${p}">Comprar ${k.nome}</a></div>`;
    }).join('')}</div>
    <div class="pacote mensal" style="margin-top:18px">
      <div><span class="tag cor" style="align-self:flex-start">Para bares, restaurantes e DJs</span>
        <h3 style="margin-top:8px">${PACOTES.auditorio.nome}</h3><div class="preco">R$ ${PACOTES.auditorio.preco}<small> por mês</small></div></div>
      <ul><li>Tudo do ${PACOTES.diamante.nome}</li><li class="novo">${RECURSOS.duetoLivre} (10 celulares por mês; +10 por R$ 5)</li><li class="novo">Nome e logo da sua casa na tela</li><li class="novo">Cobrança mensal no cartão, cancele quando quiser</li></ul>
      <a class="btn" href="#comprar-auditorio">Assinar ${PACOTES.auditorio.nome}</a>
    </div>
  </div></section>
  <section class="band" style="background:var(--bg2)"><div class="wrap garantia">
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="56" fill="var(--sol)"/><circle cx="60" cy="60" r="44" fill="none" stroke="#1a1300" stroke-width="3" stroke-dasharray="4 6"/><text x="60" y="58" text-anchor="middle" font-family="Baloo 2" font-weight="800" font-size="34" fill="#1a1300">7</text><text x="60" y="80" text-anchor="middle" font-family="Nunito Sans" font-weight="800" font-size="13" fill="#1a1300">DIAS</text></svg>
    <div><h2>Garantia de 7 dias</h2><p>Comprou e não gostou? Em até 7 dias depois da compra você pede o dinheiro de volta, sem precisar explicar. É só mandar um e-mail para <b>${esc(CONTATO)}</b> com o e-mail da sua conta.</p></div>
  </div></section>
  <section class="band"><div class="wrap">
    <h2>O que você precisa</h2>
    <div class="passos">
      <div class="card"><b>Uma TV ou computador</b>Com internet e navegador (Chrome, Edge, Safari). Smart TV com navegador também serve, ou um notebook ligado na TV pelo cabo HDMI.</div>
      <div class="card"><b>Caixa de som e microfone</b>O som sai pela TV ou pelo computador. Use o microfone e a caixa que você já tem.</div>
      <div class="card"><b>Celulares dos convidados</b>Só para pedir música pelo QR Code. Eles não precisam baixar nada nem criar conta.</div>
    </div>
  </div></section>
  <section class="band" style="background:var(--bg2)"><div class="wrap faq">
    <h2>Perguntas frequentes</h2>
    ${FAQ.map(([p, r]) => `<details><summary>${p}</summary><p>${r}</p></details>`).join('')}
  </div></section>
  <section class="band"><div class="wrap" style="text-align:center">
    <h2>Pronto para soltar a voz?</h2>
    <p class="muted">Pagamento único, acesso na hora, garantia de 7 dias.</p>
    <div class="linha" style="justify-content:center"><a class="btn" href="#inicio" data-ir="pacotes">Escolher meu pacote</a><a class="btn sec" href="#teste">Testar grátis</a></div>
  </div></section>
  <div class="barra-cta"><a class="btn sec" href="#teste">Testar grátis</a><a class="btn" href="#inicio" data-ir="pacotes">Comprar · R$ ${PACOTES.prata.preco}</a></div>
  <footer class="rodape">${REAL
    ? `Palco Karaokê · Contato: ${esc(CONTATO)} · <a href="https://www.instagram.com/palcokaraokebr/" target="_blank" rel="noopener">Instagram @palcokaraokebr</a> · As músicas tocam pelo YouTube e pertencem aos seus donos; o Palco Karaokê não vende nem distribui músicas.${CONF.pixel ? " Este site usa o Pixel da Meta para medir os anúncios." : ""}`
    : 'Modo demonstração: pagamentos e contas são simulados e ficam só neste navegador.'}</footer>`;
  ligaTopo();
}

/* ---------- Assinatura mensal (bares e DJs) ---------- */
function telaAssinar(k) {
  const u = U;
  app.innerHTML = topo() + `<section class="band"><div class="form card">
    <h2>${k.nome}</h2>
    ${u?.mensalAte ? `<p>Sua assinatura está ativa até ${new Date(u.mensalAte).toLocaleDateString('pt-BR')} e renova sozinha.</p><a class="btn" href="#festa">Abrir festa</a>` : `
    <p class="preco" style="font-family:'Baloo 2';font-size:40px;font-weight:800;margin:0">R$ ${k.preco} <small style="font-size:18px">por mês</small></p>
    <p class="muted">Assinatura no cartão de crédito pelo Mercado Pago. A cobrança se repete todo mês e você cancela quando quiser.</p>
    <form id="f">
      ${u ? `<p>Conta: <b>${esc(u.email)}</b></p>` : `<label for="em">Seu e-mail (vai ser o seu login)</label><input id="em" type="email" required autocomplete="email">`}
      <p style="margin-top:18px"><button type="submit" id="pagar">Assinar com cartão</button></p>
      <p class="muted small">Você vai para a página segura do Mercado Pago e volta aqui depois de assinar. Use no Mercado Pago o mesmo e-mail daqui.</p>
    </form>`}
  </div></section>`;
  ligaTopo();
  $('#f')?.addEventListener('submit', async e => {
    e.preventDefault();
    const bt = $('#pagar'); bt.disabled = true; bt.textContent = 'Abrindo a assinatura…';
    pixel('InitiateCheckout', { value: k.preco, currency: 'BRL', content_name: k.nome });
    const r = await chama('checkout', { pacote: 'auditorio', email: $('#em')?.value.trim() });
    if (r?.pedido) ls.set('pk_ultimo_pedido', { pedido: r.pedido, t: r.token });
    if (!r?.url) { aviso(r?.erro || 'Não deu certo. Tente de novo.'); bt.disabled = false; bt.textContent = 'Assinar com cartão'; return; }
    location.href = r.url;
  });
}

/* ---------- Compra real (Mercado Pago) ---------- */
function telaComprar(p) {
  if (!REAL) return telaComprarDemo(p);
  if (!PACOTES[p]) p = 'ouro';
  const k = PACOTES[p], u = U, atual = k.mensal ? null : u?.base;
  const dif = atual ? k.preco - precoCheio(atual) : k.preco;
  if (k.mensal) return telaAssinar(k);
  app.innerHTML = topo() + `<section class="band"><div class="form card">
    <h2>Pacote ${k.nome}</h2>
    ${u?.pacote === 'auditorio' && !atual ? `<p>Sua assinatura do ${PACOTES.auditorio.nome} já inclui tudo isso.</p><a class="btn" href="#festa">Abrir festa</a>` : atual && dif <= 0 ? `<p>Você já tem o pacote ${PACOTES[atual].nome}, que inclui tudo isso.</p><a class="btn" href="#festa">Abrir festa</a>` : `
    <p class="preco" style="font-family:'Baloo 2';font-size:40px;font-weight:800;margin:0">${atual ? 'R$ ' + dif : precoHTML(p)}</p>${!atual && p === 'prata' && PROMO ? '<p class="promo" style="margin:6px 0 0">Promoção de fim de ano até 31/12</p>' : ''}
    <p class="muted">${atual ? `Upgrade do ${PACOTES[atual].nome}: você paga só a diferença.` : 'Pagamento único. Pix ou cartão pelo Mercado Pago.'}</p>
    <form id="f">
      ${u ? `<p>Conta: <b>${esc(u.email)}</b></p>` : `<label for="em">Seu e-mail (vai ser o seu login)</label><input id="em" type="email" required autocomplete="email">`}
      <p style="margin-top:18px"><button type="submit" id="pagar" data-m="cartao">Pagar com Pix ou cartão</button></p>
      <p class="muted small">Você vai para a página segura do Mercado Pago e volta aqui depois de pagar.</p>
    </form><div id="pixbox" hidden></div>`}
  </div></section>`;
  ligaTopo();
  $('#f')?.addEventListener('submit', async e => {
    e.preventDefault();
    const metodo = e.submitter?.dataset.m || 'pix', bt = e.submitter || $('#pagar'), txt = bt.textContent;
    document.querySelectorAll('#f button').forEach(b => b.disabled = true); bt.textContent = 'Abrindo o pagamento…';
    pixel('InitiateCheckout', { value: dif, currency: 'BRL', content_name: k.nome });
    const r = await chama('checkout', { pacote: p, email: $('#em')?.value.trim(), metodo });
    const volta = () => { document.querySelectorAll('#f button').forEach(b => b.disabled = false); bt.textContent = txt; };
    if (r?.pedido) ls.set('pk_ultimo_pedido', { pedido: r.pedido, t: r.token });
    if (r?.pix) return mostraPix(r);
    if (!r?.url) { aviso(r?.erro || 'Não deu certo. Tente de novo.'); return volta(); }
    location.href = r.url;
  });
  function mostraPix(r) {
    $('#f').hidden = true;
    const box = $('#pixbox'); box.hidden = false;
    box.innerHTML = `<p><b>Pague com Pix</b> no app do seu banco: leia o QR Code ou use o código copia e cola.</p>
      <div class="pix"><img alt="QR Code Pix" src="data:image/png;base64,${esc(r.pix.img)}"></div>
      <input id="pixcod" readonly value="${esc(r.pix.qr)}" aria-label="Código Pix copia e cola">
      <p style="margin-top:10px"><button type="button" id="copiapix">Copiar código Pix</button></p>
      <p class="muted" id="pixst">Aguardando o pagamento… assim que cair, esta página avança sozinha.</p>`;
    $('#copiapix').addEventListener('click', () => { $('#pixcod').select(); navigator.clipboard?.writeText(r.pix.qr).then(() => aviso('Código copiado'), () => aviso('Selecione e copie o código')); });
    let n = 0;
    const confere = async () => {
      if (!$('#pixbox')) return;
      const st = await chama('ativar', { pedido: r.pedido, token: r.token, so_status: true });
      if (st?.status && st.status !== 'pendente') { location.href = location.pathname + '?pedido=' + encodeURIComponent(r.pedido) + '&t=' + encodeURIComponent(r.token) + '&r=ok'; return; }
      if (++n < 225) setTimeout(confere, 4000); else $('#pixst').textContent = 'O código venceu. Volte e gere outro.';
    };
    setTimeout(confere, 4000);
  }
}

/* Volta do Mercado Pago: espera a confirmação e cria a senha */
function telaAtivar(pedido, t, r) {
  if (!REAL) { history.replaceState(null, '', location.pathname); return telaInicio(); }
  app.innerHTML = topo() + `<section class="band"><div class="form card" id="at"><h2>Confirmando seu pagamento…</h2><p class="muted">Isso leva alguns segundos. Pagou com Pix? Pode deixar esta página aberta.</p></div></section>`;
  ligaTopo();
  let tentativas = 0;
  const limpa = () => history.replaceState(null, '', location.pathname + '#festa');
  const confere = async () => {
    const st = await chama('ativar', { pedido, token: t, so_status: true });
    const el = $('#at'); if (!el) return;
    if (st?.erro) { el.innerHTML = `<h2>Link inválido</h2><p>${esc(st.erro)}</p><a class="btn" href="${location.pathname}">Voltar</a>`; return; }
    if (st.status === 'recusado' || r === 'falhou' && st.status === 'pendente' && tentativas > 2) { el.innerHTML = `<h2>Pagamento não aprovado</h2><p>Nada foi cobrado. Você pode tentar de novo com outra forma de pagamento.</p><a class="btn" href="${location.pathname}#comprar-${esc(st.pacote)}">Tentar de novo</a>`; return; }
    if (st.status === 'pendente') { if (++tentativas < 100) setTimeout(confere, 4000); else el.innerHTML = '<h2>Ainda aguardando o pagamento</h2><p>Assim que ele for confirmado, volte por este mesmo link.</p>'; return; }
    const chaveCompra = 'pk_px_' + pedido;
    if (!ls.get(chaveCompra, false)) { ls.set(chaveCompra, true); pixel('Purchase', { value: PACOTES[st.pacote]?.preco || 0, currency: 'BRL', content_name: PACOTES[st.pacote]?.nome || st.pacote }); }
    if (st.tem_conta) {
      await chama('ativar', { pedido, token: t });
      el.innerHTML = `<h2>Pacote ${esc(PACOTES[st.pacote]?.nome || '')} liberado!</h2><p>Entre com a sua conta <b>${esc(st.email)}</b>.</p><a class="btn" href="${location.pathname}#entrar">Entrar</a>`;
      if (U) { await carregaUsuario(); limpa(); rota(); }
      return;
    }
    el.innerHTML = `<h2>Pagamento aprovado! 🎉</h2><p>Agora crie uma senha para a sua conta <b>${esc(st.email)}</b>.</p>
      <form id="fs"><label for="se">Senha (mínimo 6 caracteres)</label><input id="se" type="password" minlength="6" required autocomplete="new-password">
      <p style="margin-top:18px"><button>Criar minha conta</button></p></form>`;
    $('#fs').addEventListener('submit', async e => {
      e.preventDefault();
      const senha = $('#se').value, bt = $('#fs button'); bt.disabled = true;
      const res = await chama('ativar', { pedido, token: t, senha });
      if (!res?.ok) { aviso(res?.erro || 'Não deu certo.'); bt.disabled = false; return; }
      await sb.auth.signInWithPassword({ email: st.email, password: senha });
      await carregaUsuario(); ls.set('pk_ultimo_pedido', null); limpa(); rota();
    });
  };
  confere();
}

/* ---------- Entrar (real) ---------- */
function telaEntrar() {
  if (!REAL) return telaEntrarDemo();
  const ult = ls.get('pk_ultimo_pedido', null);
  app.innerHTML = topo() + `<section class="band"><div class="form card">
    <h2>Entrar</h2>
    <form id="f">
      <label for="em">E-mail</label><input id="em" type="email" required autocomplete="email">
      <label for="se">Senha</label><input id="se" type="password" required autocomplete="current-password">
      <p style="margin-top:18px"><button type="submit">Entrar</button></p>
    </form>
    <p class="small"><button class="fant" id="esqueci" type="button" style="padding:6px 14px;min-height:36px">Esqueci minha senha</button></p>
    ${ult ? `<p class="small">Acabou de pagar? <a href="${location.pathname}?pedido=${esc(ult.pedido)}&t=${esc(ult.t)}">Criar sua senha aqui</a>.</p>` : ''}
    <p class="muted small">Ainda não tem conta? <a href="#inicio" data-ir="pacotes">Escolha um pacote</a>.</p>
  </div></section>`;
  ligaTopo();
  $('#f').addEventListener('submit', async e => {
    e.preventDefault();
    const { error } = await sb.auth.signInWithPassword({ email: $('#em').value.trim(), password: $('#se').value });
    if (error) { aviso('E-mail ou senha incorretos.'); return; }
    await carregaUsuario();
    if (!U?.pacote) { aviso('Sua conta ainda não tem um pacote.'); location.hash = '#inicio'; return; }
    location.hash = '#festa';
  });
  $('#esqueci').addEventListener('click', async () => {
    const em = $('#em').value.trim(); if (!em) { $('#em').focus(); aviso('Escreva seu e-mail primeiro'); return; }
    await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname });
    aviso('Se esse e-mail tiver conta, enviamos um link para criar uma nova senha.');
  });
}
function telaNovaSenha() {
  if (!REAL) return telaInicio();
  app.innerHTML = topo() + `<section class="band"><div class="form card"><h2>Nova senha</h2>
    <form id="f"><label for="se">Nova senha (mínimo 6 caracteres)</label><input id="se" type="password" minlength="6" required autocomplete="new-password">
    <p style="margin-top:18px"><button>Salvar senha</button></p></form></div></section>`;
  ligaTopo();
  $('#f').addEventListener('submit', async e => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: $('#se').value });
    if (error) {
      const m = error.code === 'same_password' ? 'Essa já é a sua senha atual. Escolha uma diferente, ou só clique em Entrar com ela.'
        : error.code === 'weak_password' ? 'Senha muito fraca. Use pelo menos 6 caracteres.'
        : /session/i.test(error.message || '') ? 'O link expirou. Peça outro em "Esqueci minha senha".'
        : 'Não deu para salvar a senha. Tente de novo.';
      aviso(m); return;
    }
    await carregaUsuario(); aviso('Senha salva!'); location.hash = '#festa';
  });
}

/* ---------- 1 TV por conta ---------- */
const aparelho = (() => { let a = ls.get('pk_aparelho', null); if (!a) { a = Math.random().toString(36).slice(2) + Date.now().toString(36); ls.set('pk_aparelho', a); } return a; })();
let vigia = null;
async function assumeTela() {
  if (!REAL || !U) return;
  await sb.from('telas_ativas').upsert({ user_id: U.id, aparelho, visto_em: new Date().toISOString() });
  clearInterval(vigia);
  vigia = setInterval(async () => {
    if (location.hash !== '#festa') return clearInterval(vigia);
    const { data } = await sb.from('telas_ativas').select('aparelho').eq('user_id', U.id).maybeSingle();
    if (data && data.aparelho !== aparelho) {
      clearInterval(vigia); player?.pauseVideo?.();
      modal(`<h2>Sua conta foi aberta em outra tela</h2><p>Cada licença funciona em uma TV por vez. A festa continua lá.</p><div class="linha"><button id="aqui">Usar nesta tela</button><button class="sec" data-fecha>Fechar</button></div>`, m => $('#aqui', m).addEventListener('click', () => { fechaModal(); assumeTela(); player?.playVideo?.(); }));
    }
  }, 30000);
}

/* ---------- Modo demonstração (sem servidor) ---------- */
function telaComprarDemo(p) {
  if (!PACOTES[p]) p = 'ouro';
  const k = PACOTES[p], u = usuario();
  app.innerHTML = topo() + `<section class="band"><div class="form card">
    <h2>Pacote ${k.nome} — R$ ${k.preco}</h2>
    <p class="simulado">Pagamento simulado: nenhum dinheiro é cobrado neste protótipo.</p>
    <form id="f">
      ${u ? `<p>Você está entrando como <b>${esc(u.email)}</b>. A compra vai mudar seu pacote para ${k.nome}.</p>` : `
      <label for="em">Seu e-mail</label><input id="em" type="email" required autocomplete="email">
      <label for="se">Crie uma senha</label><input id="se" type="password" minlength="4" required autocomplete="new-password">`}
      <label for="fp">Forma de pagamento</label>
      <select id="fp"><option>Pix</option><option>Cartão de crédito</option></select>
      <p style="margin-top:18px"><button type="submit">Continuar para o pagamento</button></p>
    </form>
    <div id="pg" hidden>
      <p>Escaneie o código Pix abaixo no app do seu banco.</p>
      <div class="pix" id="pixqr"></div>
      <p class="simulado" style="text-align:center">Código de exemplo, não paga nada.</p>
      <button id="ok" style="width:100%">Simular pagamento aprovado</button>
    </div>
  </div></section>`;
  ligaTopo();
  let dados;
  $('#f').addEventListener('submit', async e => {
    e.preventDefault();
    if (!u) {
      const email = $('#em').value.trim().toLowerCase();
      if (contas()[email]) { aviso('Esse e-mail já tem conta. Use "Entrar".'); return; }
      dados = { email, senha: await hash($('#se').value) };
    } else dados = { email: u.email, senha: u.senha };
    $('#f').hidden = true; $('#pg').hidden = false;
    $('#pixqr').innerHTML = qrImg('PIX-SIMULADO-' + p + '-' + Date.now());
  });
  $('#ok').addEventListener('click', () => {
    const c = contas(); c[dados.email] = { ...c[dados.email], ...dados, pacote: p, desde: Date.now() };
    ls.set('pk_contas', c); ls.set('pk_sessao', dados.email);
    aviso('Pagamento aprovado! Seu acesso está liberado.');
    location.hash = '#festa';
  });
}

/* ---------- Entrar ---------- */
function telaEntrarDemo() {
  app.innerHTML = topo() + `<section class="band"><div class="form card">
    <h2>Entrar</h2>
    <form id="f">
      <label for="em">E-mail</label><input id="em" type="email" required autocomplete="email">
      <label for="se">Senha</label><input id="se" type="password" required autocomplete="current-password">
      <p style="margin-top:18px"><button type="submit">Entrar</button></p>
    </form>
    <p class="muted small">Ainda não tem conta? <a href="#inicio" data-ir="pacotes">Escolha um pacote</a>.</p>
    <p class="simulado">Para testar rápido: <button class="sec" id="demo" type="button" style="padding:6px 14px;min-height:36px">Entrar como teste (Microfone sem Fio)</button></p>
  </div></section>`;
  ligaTopo();
  $('#f').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#em').value.trim().toLowerCase(), c = contas()[email];
    if (!c || c.senha !== await hash($('#se').value)) { aviso('E-mail ou senha incorretos.'); return; }
    ls.set('pk_sessao', email); location.hash = '#festa';
  });
  $('#demo').addEventListener('click', async () => {
    const c = contas(); c['teste@exemplo.com'] = { email: 'teste@exemplo.com', senha: await hash('teste'), pacote: 'diamante', desde: Date.now() };
    ls.set('pk_contas', c); ls.set('pk_sessao', 'teste@exemplo.com'); location.hash = '#festa';
  });
}

/* ---------- Painel de vendas (só administradora) ---------- */
const brl = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataBR = d => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
async function telaPainel() {
  app.innerHTML = topo() + `<main class="band"><div class="wrap">
    <h1 style="font-size:clamp(30px,4vw,44px)">Painel de vendas</h1>
    <div id="pn"><p class="muted">Carregando vendas…</p></div>
  </div></main><div class="modal" id="modal"><div class="card" id="modalc"></div></div>`;
  ligaTopo();
  const r = await chama('painel', { acao: 'listar' });
  const el = $('#pn'); if (!el) return;
  if (!r?.vendas) { el.innerHTML = `<p>${esc(r?.erro || 'Não foi possível carregar.')}</p>`; return; }
  const V = r.vendas, boas = V.filter(v => v.status !== 'devolvido');
  const hoje = new Date(), mes = v => { const d = new Date(v.pago_em || v.criado_em); return d.getMonth() === hoje.getMonth() && d.getFullYear() === hoje.getFullYear(); };
  const soma = a => a.reduce((t, v) => t + Number(v.valor), 0), nv = n => n + (n === 1 ? ' venda' : ' vendas');
  const porPac = [...ordem, 'auditorio'].map(p => ({ p, n: boas.filter(v => v.pacote === p).length }));
  const maxN = Math.max(1, ...porPac.map(x => x.n));
  el.innerHTML = `
    <div class="kpis">
      <div class="card"><span class="muted small">Receita este mês</span><b>${brl(soma(boas.filter(mes)))}</b><span class="small muted">${nv(boas.filter(mes).length)}</span></div>
      <div class="card"><span class="muted small">Receita total</span><b>${brl(soma(boas))}</b><span class="small muted">${nv(boas.length)}</span></div>
      <div class="card"><span class="muted small">Devoluções</span><b>${V.length - boas.length}</b><span class="small muted">${brl(soma(V.filter(v => v.status === 'devolvido')))}</span></div>
    </div>
    <div class="card" style="margin-top:16px"><h3>Vendas por pacote</h3>
      ${porPac.map(x => `<div class="barra"><span>${PACOTES[x.p].nome}</span><div><i style="width:${(x.n / maxN) * 100}%"></i></div><b>${x.n}</b></div>`).join('')}
    </div>
    <h3 style="margin-top:24px">Todas as vendas</h3>
    <p class="muted small">A garantia é de 7 dias. "Devolver" devolve o dinheiro pelo Mercado Pago e tira o pacote do cliente.</p>
    ${V.length ? `<table class="stack vendas"><thead><tr><th>Data</th><th>Cliente</th><th>Pacote</th><th>Valor</th><th>Situação</th><th></th></tr></thead><tbody>
      ${V.map((v, i) => { const dias = Math.floor((Date.now() - new Date(v.pago_em || v.criado_em)) / 864e5); return `<tr>
        <td data-l="Data">${dataBR(v.pago_em || v.criado_em)}</td><td data-l="Cliente">${esc(v.email)}</td><td data-l="Pacote">${esc(PACOTES[v.pacote]?.nome || (v.pacote === 'extra10' ? '+10 celulares no dueto' : v.pacote))}</td><td class="num" data-l="Valor">${brl(v.valor)}</td>
        <td data-l="Situação">${v.status === 'devolvido' ? '<span class="tag">Devolvida</span>' : `<span class="tag cor">Paga</span> <span class="small muted">${dias < 7 ? `garantia: ${7 - dias} dia(s)` : 'garantia encerrada'}</span>`}</td>
        <td data-l="">${v.status === 'devolvido' ? '' : `<button class="fant" data-dev="${i}" style="padding:6px 12px;min-height:36px;font-size:13px">${v.pacote === 'auditorio' ? 'Cancelar assinatura' : 'Devolver'}</button>`}</td></tr>`; }).join('')}
    </tbody></table>` : '<p class="muted">Nenhuma venda ainda. Quando alguém comprar, aparece aqui.</p>'}`;
  el.querySelectorAll('[data-dev]').forEach(b => b.addEventListener('click', () => {
    const v = V[+b.dataset.dev];
    if (v.pacote === 'auditorio') return modal(`<h3>Cancelar a assinatura?</h3><p>Cliente: <b>${esc(v.email)}</b></p>
      <p>As próximas cobranças param e o acesso mensal sai da conta na hora. Para devolver o dinheiro de um mês já pago, faça pelo site do Mercado Pago. <b>Isso não pode ser desfeito.</b></p>
      <div class="linha"><button id="simdev">Sim, cancelar</button><button class="sec" data-fecha>Voltar</button></div>`, m => {
      $('#simdev', m).addEventListener('click', async e => {
        e.target.disabled = true; e.target.textContent = 'Cancelando…';
        const res = await chama('painel', { acao: 'devolver', pedido: v.id });
        fechaModal();
        if (res?.ok) { aviso('Assinatura cancelada.'); telaPainel(); } else aviso(res?.erro || 'Não deu certo.');
      });
    });
    modal(`<h3>Devolver ${brl(v.valor)}?</h3><p>Cliente: <b>${esc(v.email)}</b> · Pacote ${esc(PACOTES[v.pacote]?.nome || '')}</p>
      <p>O dinheiro volta para o cliente pelo Mercado Pago e o pacote dessa compra é retirado da conta dele. <b>Isso não pode ser desfeito.</b></p>
      <div class="linha"><button id="simdev">Sim, devolver</button><button class="sec" data-fecha>Cancelar</button></div>`, m => {
      $('#simdev', m).addEventListener('click', async e => {
        e.target.disabled = true; e.target.textContent = 'Devolvendo…';
        const res = await chama('painel', { acao: 'devolver', pedido: v.id });
        fechaModal();
        if (res?.ok) { aviso('Devolução feita.'); telaPainel(); } else aviso(res?.erro || 'Não deu certo.');
      });
    });
  }));
}

/* ---------- QR ---------- */
function qrImg(texto) {
  try { const q = qrcode(0, 'M'); q.addData(texto); q.make(); return q.createImgTag(6, 8, 'QR Code'); }
  catch { return '<p style="color:#000;font-size:13px">QR indisponível</p>'; }
}

/* ---------- YouTube ---------- */
function idDoLink(s) {
  const m = String(s).match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/) || String(s).trim().match(/^([\w-]{11})$/);
  return m ? m[1] : null;
}
/* Sugestões enquanto digita: lista embaixo do campo; escolher uma já busca. */
const sugerirYT = q => usuario()?.teste ? Promise.resolve(MUSICAS_TESTE.map(m => m.titulo).filter(t => semAcento(t).includes(semAcento(q))).slice(0, 8)) : REAL ? chama('sugerir', { q }).then(r => r?.itens || []).catch(() => []) : Promise.resolve([]);
function ligaSugestoes(input, fonte, aoEscolher) {
  const w = document.createElement('div'); w.className = 'sugwrap'; w.style.flex = input.style.flex || '1 1 auto';
  input.style.flex = ''; input.parentNode.insertBefore(w, input); w.appendChild(input);
  input.setAttribute('autocomplete', 'off');
  const ul = document.createElement('ul'); ul.className = 'sug'; ul.hidden = true; ul.setAttribute('role', 'listbox'); w.appendChild(ul);
  let t = null, itens = [], sel = -1, ultima = '';
  const fecha = () => { ul.hidden = true; sel = -1; };
  const pinta = () => { ul.innerHTML = itens.map((x, i) => `<li role="option" data-i="${i}" ${i === sel ? 'aria-selected="true"' : ''}>${esc(x)}</li>`).join(''); ul.hidden = !itens.length; };
  const escolhe = i => { input.value = itens[i]; fecha(); aoEscolher(itens[i]); };
  ul.addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); escolhe(+li.dataset.i); } });
  input.addEventListener('input', () => {
    clearTimeout(t); const q = input.value.trim();
    if (q.length < 2 || idDoLink(q)) { itens = []; return fecha(); }
    t = setTimeout(async () => { ultima = q; const r = await fonte(q); if (ultima !== q || input.value.trim() !== q) return; itens = r.slice(0, 8); sel = -1; pinta(); }, 250);
  });
  input.addEventListener('keydown', e => {
    if (ul.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : itens.length - 1)) % itens.length; pinta(); }
    else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); escolhe(sel); }
    else if (e.key === 'Escape') fecha();
  });
  input.addEventListener('blur', () => setTimeout(fecha, 150));
  input.form?.addEventListener('submit', () => { clearTimeout(t); ultima = ''; fecha(); });
}
async function buscarYT(q) {
  if (usuario()?.teste) {
    const termos = semAcento(q).split(/\s+/).filter(Boolean);
    const achou = MUSICAS_TESTE.filter(m => termos.some(t => semAcento(m.titulo).includes(t)));
    return { itens: achou.length ? achou : MUSICAS_TESTE, aviso: achou.length ? '' : 'No teste grátis dá para cantar estas músicas. Comprando, você busca qualquer música do YouTube.' };
  }
  if (REAL) return chama('buscar', { q });
  const chave = cfg().chave;
  if (!chave) return { semChave: true };
  const u = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=12&q=' + encodeURIComponent(q + ' karaoke') + '&key=' + encodeURIComponent(chave);
  try {
    const r = await fetch(u), j = await r.json();
    if (j.error) return { erro: j.error.message };
    return { itens: j.items.map(i => ({ id: i.id.videoId, titulo: decode(i.snippet.title), canal: decode(i.snippet.channelTitle) })) };
  } catch { return { erro: 'Sem conexão com o YouTube.' }; }
}
async function tituloDe(id) {
  try { const r = await fetch('https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)); const j = await r.json(); return j.title || 'Música do YouTube'; }
  catch { return 'Música do YouTube'; }
}
const thumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;
let ytPronto = null;
function carregaYT() {
  if (ytPronto) return ytPronto;
  ytPronto = new Promise(res => { window.onYouTubeIframeAPIReady = res; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s); });
  return ytPronto;
}

/* ---------- Estado da festa ---------- */
const festaVazia = () => ({ fila: [], tocando: null, historico: [], inicio: Date.now(), torneio: false });
let F = ls.get('pk_festa', null) || festaVazia();
const salva = () => { ls.set('pk_festa', F); transmite(); };
const canal = ('BroadcastChannel' in window) ? new BroadcastChannel('pk_publico') : null;
let conexoes = [];
function resumoEstado() {
  return { tocando: F.tocando && { titulo: F.tocando.titulo, cantor: F.tocando.cantor, uid: F.tocando.uid }, fila: F.fila.slice(0, 8).map(m => ({ titulo: m.titulo, cantor: m.cantor })) };
}
function transmite() {
  const est = resumoEstado();
  canal?.postMessage({ t: 'estado', est, F, cfg: cfg(), sala: salaId(), foto: tem('foto') });
  const setores = setoresFirma(); conexoes.forEach(c => { try { c.open && c.send({ t: 'estado', est, setores }); } catch {} });
}
function salaId() {
  let s = ls.get('pk_sala', null);
  if (!s) { s = 'palcokaraoke-' + Math.random().toString(36).slice(2, 10); ls.set('pk_sala', s); }
  return s;
}
const linkCelular = () => location.origin + location.pathname + '?sala=' + encodeURIComponent(salaId());

function adicionaPedido(p) {
  if (!usuario()) return { erro: 'O teste grátis desta festa acabou.' };
  const c = cfg();
  if (tem('limite') && c.limite > 0 && p.cantor) {
    const n = F.fila.filter(m => m.cantor.toLowerCase() === p.cantor.toLowerCase()).length;
    if (n >= c.limite) return { erro: `Limite de ${c.limite} música(s) por pessoa na fila.` };
  }
  F.fila.push({ id: p.id, titulo: String(p.titulo).slice(0, 140), cantor: String(p.cantor || 'Convidado').slice(0, 40), setor: setoresFirma().includes(p.setor) ? p.setor : '', foto: tem('foto') && typeof p.foto === 'string' && p.foto.startsWith('data:image/') ? p.foto : '', uid: Math.random().toString(36).slice(2) });
  salva(); desenhaFila();
  if (!F.tocando) proxima();
  return { posicao: F.fila.length };
}

/* ---------- Conexão com celulares (PeerJS) ---------- */
let peer = null;
function abreSala(tentativa = 0) {
  if (!tem('qr') || peer || typeof Peer === 'undefined') { if (typeof Peer === 'undefined') statusSala('Pedidos pelo celular indisponíveis (sem conexão).'); return; }
  peer = new Peer(salaId());
  peer.on('open', () => statusSala('Pronto para receber pedidos', true));
  peer.on('error', e => {
    if (e.type === 'unavailable-id' && tentativa < 2) { peer.destroy(); peer = null; ls.set('pk_sala', null); desenhaConvite(); abreSala(tentativa + 1); }
    else statusSala('Pedidos pelo celular com problema: ' + e.type);
  });
  peer.on('disconnected', () => { try { peer.reconnect(); } catch {} });
  peer.on('connection', c => {
    conexoes.push(c);
    c.on('open', () => c.send({ t: 'estado', est: resumoEstado(), festa: cfg().nomeFesta, foto: tem('foto'), dueto: tem('dueto') && !usuario()?.teste, duetoLivre: tem('duetoLivre'), setores: setoresFirma() }));
    c.on('close', () => { conexoes = conexoes.filter(x => x !== c); });
    c.on('data', async d => {
      if (!d || typeof d !== 'object') return;
      if (d.t === 'dueto' && tem('dueto')) {
        if (!(await aceitaAparelho(d.aparelho))) { c.send({ t: 'duetoNegado' }); aviso(`Limite do dueto deste mês atingido (${Cota.limite} celulares). Compre mais 10 em Ajustes.`); return; }
        const novo = !c.dueto; c.dueto = String(d.nome || 'Convidado').slice(0, 40); c.setor = setoresFirma().includes(d.setor) ? d.setor : ''; if (novo) aviso(`${c.dueto} entrou no modo dueto`);
      }
      if (d.t === 'cantando' && c.dueto && F.tocando && d.uid === F.tocando.uid) c.cantando = d.uid;
      if (d.t === 'notaVoz' && DuetoEspera) DuetoEspera(c, Math.max(40, Math.min(100, Math.round(+d.nota) || 0)));
      if (d.t === 'sugere') { const q = String(d.q || '').slice(0, 80); c.send({ t: 'sugestoes', q: d.q, itens: await sugerirYT(q) }); }
      if (d.t === 'busca') c.send({ t: 'resultados', q: d.q, ...(await buscarYT(String(d.q).slice(0, 100))) });
      if (d.t === 'pedido') {
        const id = idDoLink(d.id); if (!id) return c.send({ t: 'erro', msg: 'Link inválido.' });
        const r = adicionaPedido({ ...d, id, titulo: d.titulo || await tituloDe(id) });
        c.send(r.erro ? { t: 'erro', msg: r.erro } : { t: 'ok', posicao: r.posicao });
        if (!r.erro) aviso(`${d.cantor || 'Convidado'} pediu uma música`);
      }
    });
  });
}
function statusSala(txt, ok) { const s = $('#statusSala'); if (s) { s.textContent = txt; s.style.color = ok ? 'var(--ok)' : 'var(--sol)'; } }

/* ---------- Tela da festa (TV) ---------- */
let player = null, abaAtual = 'buscar';
function telaFesta() {
  aplicaMarca();
  const u = usuario();
  app.innerHTML = topo() + `<main class="festa">
    <section>
      <div class="tela">
        <div class="vazio" id="vazio"><div>${temaAtual() ? `<p class="faixa-tema">${esc(TEMAS[temaAtual()].nome)}</p><h2>${esc(TEMAS[temaAtual()].titulo(cfg().homenageado))}</h2>` : '<h2>A fila está vazia</h2>'}<p class="muted">Busque uma música ou peça pelo celular.</p></div></div>
        <div id="player"></div>
        <div class="overlay" id="ov"></div>
      </div>
      <div class="agora"><div class="titulo" id="agora">Nada tocando</div>
        <div class="linha"><button class="sec" id="pular">Pular</button><button id="fim">Terminar e dar nota</button><button class="sec" id="cheia" title="Tela cheia">Tela cheia</button>${tem('nota') && cfg().mic && !Mic.an ? '<button class="sec" id="ligaMic">Ligar microfone</button>' : ''}</div></div>
      <div class="card" style="margin-top:16px">
        <div class="abas" role="toolbar">${[['buscar','Buscar música'],['ranking','Ranking'],['torneio','Torneio'],['resumo','Resumo'],['ajustes','Ajustes']].map(([k,n]) => `<button data-aba="${k}" aria-pressed="${k===abaAtual}">${n}</button>`).join('')}</div>
        <div id="aba" style="margin-top:14px"></div>
      </div>
    </section>
    <aside class="lado">
      ${tem('qr') ? `<div class="card convite" id="convite"></div>` : ''}
      <div class="card"><div class="linha" style="justify-content:space-between"><h3 style="margin:0">Fila</h3><span class="tag" id="qtd"></span></div><ul class="fila" id="fila" style="margin-top:10px"></ul></div>
      ${tem('publico') ? `<button class="sec" id="abrePub">Abrir tela do público (2ª TV)</button>` : bloqueio('publico')}
      <p class="muted small">Pacote ${PACOTES[u.pacote].nome} · ${esc(u.email)}</p>
    </aside>
  </main><div class="modal" id="modal"><div class="card" id="modalc"></div></div>`;
  ligaTopo();
  document.querySelectorAll('[data-aba]').forEach(b => b.addEventListener('click', () => { abaAtual = b.dataset.aba; document.querySelectorAll('[data-aba]').forEach(x => x.setAttribute('aria-pressed', x === b)); desenhaAba(); }));
  $('#pular').addEventListener('click', () => proxima());
  $('#fim').addEventListener('click', () => F.tocando && terminou());
  $('#ligaMic')?.addEventListener('click', async e => { try { await ligaMic(); e.target.remove(); aviso('Microfone ligado! A nota agora mede a voz.'); } catch { aviso('Não consegui ligar o microfone. Confira a permissão do navegador.'); } });
  $('#cheia').addEventListener('click', () => { const t = $('.tela'); (t.requestFullscreen || t.webkitRequestFullscreen)?.call(t)?.catch?.(() => {}); });
  $('#abrePub')?.addEventListener('click', () => { const w = window.open(location.pathname + '#publico', 'publico'); if (!w) aviso('Libere janelas pop-up para abrir a 2ª tela.'); setTimeout(transmite, 1500); });
  desenhaConvite(); desenhaFila(); desenhaAba(); abreSala(); assumeTela();
  if (u.teste) relogioTeste();
  if (tem('duetoLivre')) carregaCota();
  carregaYT().then(() => {
    player = new YT.Player('player', { width: '100%', height: '100%', playerVars: { autoplay: 1, rel: 0, playsinline: 1 },
      events: { onStateChange: e => { if (e.data === YT.PlayerState.ENDED) terminou(); },
                onError: () => { aviso('Esse vídeo não pode tocar fora do YouTube. Pulando…'); setTimeout(proxima, 1500); },
                onReady: () => { if (F.tocando) toca(F.tocando); else if (F.fila.length) proxima(); } } });
  });
}
function mostraListaTeste() {
  const res = $('#res'); if (!res) return;
  res.innerHTML = `<p class="small" style="margin-top:12px"><b>Escolha uma música para começar.</b> <span class="muted">No teste grátis você canta estas ${MUSICAS_TESTE.length}. Comprando, busca qualquer música do YouTube.</span></p><div class="resultados">${MUSICAS_TESTE.map((v, i) => `<div class="res"><img src="${thumb(v.id)}" alt=""><div class="t">${esc(v.titulo)}</div><button data-t="${i}">Pôr na fila</button></div>`).join('')}</div>`;
  res.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { const v = MUSICAS_TESTE[+b.dataset.t]; adicionaPedido({ id: v.id, titulo: v.titulo, cantor: $('#cantor')?.value.trim() || 'Convidado', setor: $('#setorTv')?.value }); aviso('Adicionada à fila'); b.disabled = true; b.textContent = 'Na fila'; }));
}
let relogio = null;
function relogioTeste() {
  clearInterval(relogio);
  const passo = () => {
    const ms = testeResta(), el = $('#relogio');
    if (location.hash !== '#festa') return clearInterval(relogio);
    if (ms <= 0) { clearInterval(relogio); player?.pauseVideo?.(); return fimDoTeste(); }
    if (el) el.textContent = `Teste grátis: ${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  };
  passo(); relogio = setInterval(passo, 1000);
}
function fimDoTeste() {
  modal(`<h2>Seu teste grátis acabou</h2><p>Gostou? Escolha um pacote e continue a festa agora mesmo, com qualquer música do YouTube. Pagamento único a partir de R$ ${PACOTES.prata.preco}, acesso na hora e garantia de 7 dias.</p><div class="linha"><a class="btn" href="#inicio" data-ir="pacotes" id="verPac">Ver pacotes</a></div>`,
    m => $('#verPac', m).addEventListener('click', e => { e.preventDefault(); fechaModal(); location.hash = '#inicio'; setTimeout(() => $('#pacotes')?.scrollIntoView(), 80); }));
}
function telaTeste() {
  if (usuario() && !usuario().teste) return (location.hash = '#festa');
  if (!testeInfo()) { ls.set('pk_teste', { inicio: Date.now() }); F = festaVazia(); salva(); pixel('StartTrial', { value: 0, currency: 'BRL' }); }
  if (testeResta() <= 0) {
    app.innerHTML = topo() + `<section class="band"><div class="form card" style="text-align:center"><h2>Seu teste grátis já foi usado</h2><p>Escolha um pacote para continuar. Pagamento único a partir de R$ ${PACOTES.prata.preco}, acesso na hora e garantia de 7 dias.</p><a class="btn" href="#inicio" data-ir="pacotes">Ver pacotes</a></div></section>`;
    return ligaTopo();
  }
  abaAtual = 'buscar'; location.hash = '#festa';
}
function bloqueio(r) {
  const p = pacoteMin(r);
  return `<div class="bloqueado"><b>${RECURSOS[r]}</b><br>Disponível no pacote ${PACOTES[p].nome}. <a href="#comprar-${p}">Fazer upgrade</a></div>`;
}
function desenhaConvite() {
  const el = $('#convite'); if (!el) return;
  el.innerHTML = `<div class="qr">${qrImg(linkCelular())}</div><div><b>Peça sua música!</b><span class="muted small">Aponte a câmera do celular para o código.</span><br><span class="small" id="statusSala">Conectando…</span><br><button class="sec" id="copiaLink" style="margin-top:6px;padding:6px 12px;min-height:36px;font-size:13px">Copiar link</button></div>`;
  $('#copiaLink').addEventListener('click', () => navigator.clipboard?.writeText(linkCelular()).then(() => aviso('Link copiado'), () => aviso(linkCelular())));
  if (peer?.open) statusSala('Pronto para receber pedidos', true);
}
function desenhaFila() {
  const ul = $('#fila'); if (!ul) return;
  $('#qtd').textContent = F.fila.length + (F.fila.length === 1 ? ' música' : ' músicas');
  ul.innerHTML = F.fila.length ? F.fila.map((m, i) => `<li><img class="th" src="${thumb(m.id)}" alt=""><div class="info"><b>${esc(m.cantor)}</b>${esc(m.titulo)}</div>
    <button class="sec" data-sobe="${i}" aria-label="Subir" ${i ? '' : 'disabled'}>↑</button><button class="sec" data-tira="${i}" aria-label="Remover">✕</button></li>`).join('')
    : '<li class="muted small" style="background:none">Ninguém na fila ainda.</li>';
  ul.querySelectorAll('[data-sobe]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.sobe; [F.fila[i-1], F.fila[i]] = [F.fila[i], F.fila[i-1]]; salva(); desenhaFila(); }));
  ul.querySelectorAll('[data-tira]').forEach(b => b.addEventListener('click', () => { F.fila.splice(+b.dataset.tira, 1); salva(); desenhaFila(); }));
  const ag = $('#agora'); if (ag) ag.textContent = F.tocando ? `♪ ${F.tocando.cantor}: ${F.tocando.titulo}` : 'Nada tocando';
}
/* ---------- Nota pelo microfone ----------
   Ouve o microfone enquanto a música toca e mede: quanto tempo a pessoa cantou (presença),
   se a voz ficou perto das notas musicais (afinação) e se manteve a energia (volume constante). */
const Mic = { ctx: null, an: null, buf: null, timer: null, piso: 0.01, amostras: [] };
async function ligaMic() {
  if (Mic.an) return true;
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    Mic.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = Mic.ctx.createMediaStreamSource(st);
    Mic.an = Mic.ctx.createAnalyser(); Mic.an.fftSize = 2048; src.connect(Mic.an);
    Mic.buf = new Float32Array(Mic.an.fftSize);
    // mede o barulho do ambiente por 1,5 s para saber o que é silêncio
    const r = []; for (let i = 0; i < 15; i++) { await new Promise(t => setTimeout(t, 100)); r.push(rmsMic()); }
    Mic.piso = Math.max(0.008, r.sort((a, b) => a - b)[Math.floor(r.length / 2)] * 1.8);
    return true;
  } catch { return false; }
}
function rmsMic() { Mic.an.getFloatTimeDomainData(Mic.buf); let t = 0; for (const x of Mic.buf) t += x * x; return Math.sqrt(t / Mic.buf.length); }
function tomMic() {
  // autocorrelação simples: acha a frequência fundamental da voz (70–1000 Hz)
  const b = Mic.buf, n = b.length, sr = Mic.ctx.sampleRate;
  const min = Math.floor(sr / 1000), max = Math.floor(sr / 70);
  let melhor = -1, melhorC = 0, e0 = 0; for (let i = 0; i < n; i++) e0 += b[i] * b[i];
  for (let lag = min; lag <= max; lag++) { let c = 0; for (let i = 0; i < n - lag; i++) c += b[i] * b[i + lag]; c /= e0 || 1; if (c > melhorC) { melhorC = c; melhor = lag; } }
  return melhorC > 0.5 ? sr / melhor : 0;
}
function comecaOuvir(forcar) {
  if (!Mic.an || !(forcar || cfg().mic)) return;
  Mic.amostras = []; clearInterval(Mic.timer);
  Mic.ctx.resume?.();
  Mic.timer = setInterval(() => { const v = rmsMic(); Mic.amostras.push({ v, f: v > Mic.piso ? tomMic() : 0 }); }, 120);
}
function notaDoMic(forcar) {
  clearInterval(Mic.timer);
  const a = Mic.amostras; Mic.amostras = [];
  if (!Mic.an || !(forcar || cfg().mic) || a.length < 50) return null;
  const voz = a.filter(x => x.v > Mic.piso && x.f > 0);
  const presenca = voz.length / a.length;
  const afinacao = voz.length ? voz.filter(x => { const semi = 12 * Math.log2(x.f / 440); return Math.abs(semi - Math.round(semi)) < 0.3; }).length / voz.length : 0;
  const vols = voz.map(x => x.v), media = vols.reduce((t, v) => t + v, 0) / (vols.length || 1);
  const desvio = Math.sqrt(vols.reduce((t, v) => t + (v - media) ** 2, 0) / (vols.length || 1));
  const energia = media ? Math.max(0, 1 - desvio / media) : 0;
  const bruto = Math.min(1, presenca / 0.6) * 0.5 + afinacao * 0.3 + energia * 0.2;
  return Math.max(40, Math.min(100, Math.round(45 + bruto * 55)));
}

function toca(m) {
  if (!usuario()) { player?.pauseVideo?.(); return fimDoTeste(); }
  F.tocando = m; salva(); desenhaFila();
  $('#vazio').style.display = 'none';
  const ov = $('#ov');
  if (tem('foto') && m.foto) { ov.innerHTML = `<div><img class="cantor-foto" src="${esc(m.foto)}" alt=""><h2>${esc(m.cantor)}</h2><p>${esc(m.titulo)}</p></div>`; ov.classList.add('on'); setTimeout(() => ov.classList.remove('on'), 4000); }
  player?.loadVideoById?.(m.id);
  comecaOuvir();
}
function proxima() {
  const m = F.fila.shift();
  if (m) toca(m);
  else { F.tocando = null; salva(); desenhaFila(); player?.stopVideo?.(); const v = $('#vazio'); if (v) v.style.display = ''; }
}
/* Microfone de Auditório: 10 celulares no dueto por mês, mais 10 a cada R$ 5. */
const mesSP = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
const Cota = { mes: null, aparelhos: new Set(), limite: 10 };
async function carregaCota() {
  const mes = mesSP(); Cota.mes = mes;
  if (!REAL || !U) { Cota.limite = 10; return Cota; }
  const [{ data: ap }, { data: ex }] = await Promise.all([
    sb.from('dueto_aparelhos').select('aparelho').eq('user_id', U.id).eq('mes', mes),
    sb.from('dueto_extras').select('qtd').eq('user_id', U.id).eq('mes', mes)]);
  Cota.aparelhos = new Set((ap || []).map(x => x.aparelho));
  Cota.limite = 10 + (ex || []).reduce((t, x) => t + x.qtd, 0);
  return Cota;
}
async function aceitaAparelho(ap) {
  if (!tem('duetoLivre')) return true;
  if (Cota.mes !== mesSP()) await carregaCota();
  ap = String(ap || '').slice(0, 64);
  if (ap.length < 8) return false;
  if (Cota.aparelhos.has(ap)) return true;
  if (Cota.aparelhos.size >= Cota.limite) { await carregaCota(); if (Cota.aparelhos.size >= Cota.limite) return false; }
  if (REAL && U) { const { error } = await sb.from('dueto_aparelhos').insert({ user_id: U.id, mes: Cota.mes, aparelho: ap }); if (error && error.code !== '23505') return false; }
  Cota.aparelhos.add(ap); return true;
}
async function compraExtra() {
  const r = await chama('checkout', { pacote: 'extra10' });
  if (!r?.url) return aviso(r?.erro || 'Não deu certo. Tente de novo.');
  location.href = r.url;
}

/* Modo dueto: pede a nota a cada celular que cantou esta música e espera até 3 s. */
let DuetoEspera = null;
function notasDueto(m) {
  const cs = conexoes.filter(c => c.open && c.dueto && c.cantando === m.uid);
  if (!tem('dueto') || !cs.length) return Promise.resolve([]);
  return new Promise(res => {
    const notas = [];
    const fim = () => { clearTimeout(t); DuetoEspera = null; res(notas); };
    const t = setTimeout(fim, 3000);
    DuetoEspera = (c, nota) => { if (!cs.includes(c) || notas.some(n => n.c === c)) return; notas.push({ c, cantor: c.dueto, setor: c.setor || '', nota }); if (notas.length === cs.length) fim(); };
    cs.forEach(c => { try { c.send({ t: 'fim', uid: m.uid }); } catch {} });
  });
}
const frase = n => { const f = TEMAS[temaAtual()]?.frases || ['Arrasou!', 'Mandou muito bem!', 'Valeu pela coragem!']; return n >= 95 ? f[0] : n >= 85 ? f[1] : f[2]; };
let terminando = false;
async function terminou() {
  const m = F.tocando; if (!m || terminando) return;
  if (!tem('nota')) { F.historico.push({ ...m, nota: null, foto: '', quando: Date.now() }); return proxima(); }
  terminando = true;
  player?.stopVideo?.();
  const duo = await notasDueto(m);
  conexoes.forEach(c => { if (c.cantando === m.uid) c.cantando = null; });
  /* Dueto: uma nota por celular. Senão, com o microfone ligado a nota vem da voz; sem ele, é uma nota de animação. */
  const notas = duo.length ? duo.map(d => ({ cantor: d.cantor, setor: d.setor, nota: d.nota }))
    : [{ cantor: m.cantor, nota: notaDoMic() ?? Math.round(70 + Math.random() * 30 - Math.random() * 10) }];
  if (duo.length) notaDoMic();
  notas.forEach(n => F.historico.push({ id: m.id, titulo: m.titulo, cantor: n.cantor, setor: duo.length ? n.setor || '' : m.setor || '', nota: n.nota, torneio: F.torneio, quando: Date.now() }));
  F.tocando = null; salva();
  const ov = $('#ov');
  ov.innerHTML = notas.length > 1
    ? `<div><p style="font-size:20px;margin:0">Dueto</p><div class="duo">${notas.map(n => `<div><p style="font-size:22px;margin:0">${esc(n.cantor)}</p><div class="nota">${n.nota}</div><p>${frase(n.nota)}</p></div>`).join('')}</div></div>`
    : `<div>${tem('foto') && m.foto && !duo.length ? `<img class="cantor-foto" src="${esc(m.foto)}" alt="">` : ''}<p style="font-size:22px;margin:0">${esc(notas[0].cantor)}</p><div class="nota">${notas[0].nota}</div><p>${frase(notas[0].nota)}</p></div>`;
  ov.classList.add('on');
  canal?.postMessage({ t: 'nota', lista: notas });
  setTimeout(() => { ov.classList.remove('on'); terminando = false; proxima(); desenhaAba(); }, 6000);
}

function ranking(lista) {
  const por = {};
  lista.filter(h => h.nota != null).forEach(h => { const k = h.cantor; por[k] = por[k] || { cantor: k, total: 0, n: 0, melhor: 0 }; por[k].total += h.nota; por[k].n++; por[k].melhor = Math.max(por[k].melhor, h.nota); });
  return Object.values(por).map(r => ({ ...r, media: Math.round(r.total / r.n) })).sort((a, b) => b.media - a.media || b.melhor - a.melhor);
}
function rankSetores(lista) {
  const por = {};
  lista.filter(h => h.nota != null && h.setor).forEach(h => { por[h.setor] = por[h.setor] || { setor: h.setor, total: 0, n: 0 }; por[h.setor].total += h.nota; por[h.setor].n++; });
  return Object.values(por).map(r => ({ ...r, media: Math.round(r.total / r.n) })).sort((a, b) => b.media - a.media);
}
function desenhaAba() {
  const el = $('#aba'); if (!el) return;
  if (abaAtual === 'buscar') {
    el.innerHTML = `<form id="fb" class="linha"><input id="q" placeholder="Nome da música ou cantor, ou cole um link do YouTube" style="flex:1 1 260px"><input id="cantor" placeholder="Quem vai cantar" style="flex:0 1 200px">${setoresFirma().length ? `<select id="setorTv" style="flex:0 1 160px" aria-label="Setor">${setoresFirma().map(x => `<option>${esc(x)}</option>`).join('')}</select>` : ''}<button>Buscar</button></form>
      ${temaAtual() === 'aniversario' ? '<p style="margin-top:12px"><button class="sec" id="parabens" type="button">Cantar parabéns agora</button></p>' : ''}<div id="res"></div>`;
    ligaSugestoes($('#q'), sugerirYT, () => $('#fb').requestSubmit());
    if (usuario()?.teste) setTimeout(mostraListaTeste, 0);
    $('#parabens')?.addEventListener('click', async e => {
      e.target.disabled = true;
      const r = await buscarYT('parabéns pra você');
      e.target.disabled = false;
      const v = r?.itens?.[0]; if (!v) return aviso('Não achei o parabéns agora. Busque "parabéns pra você" e ponha na fila.');
      F.fila.unshift({ id: v.id, titulo: v.titulo, cantor: 'Todo mundo', setor: '', foto: '', uid: Math.random().toString(36).slice(2) });
      salva(); desenhaFila(); if (!F.tocando) proxima(); aviso('Parabéns é a próxima!');
    });
    $('#fb').addEventListener('submit', async e => {
      e.preventDefault();
      const q = $('#q').value.trim(), cantor = $('#cantor').value.trim() || 'Convidado', res = $('#res'); if (!q) return;
      const id = idDoLink(q);
      if (id && q.length > 11) { adicionaPedido({ id, cantor, setor: $('#setorTv')?.value, titulo: await tituloDe(id) }); aviso('Adicionada à fila'); $('#q').value = ''; return; }
      res.innerHTML = '<p class="muted">Buscando…</p>';
      const r = await buscarYT(q);
      if (r.semChave) { res.innerHTML = `<p class="muted" style="margin-top:12px">A busca automática precisa da chave do YouTube (aba Ajustes). Enquanto isso: <a href="https://www.youtube.com/results?search_query=${encodeURIComponent(q + ' karaoke')}" target="_blank" rel="noopener">abra a busca no YouTube</a>, copie o link do vídeo e cole aqui.</p>`; return; }
      if (r.erro) { res.innerHTML = `<p class="muted">${esc(r.erro)}</p>`; return; }
      res.innerHTML = (r.aviso ? `<p class="muted small" style="margin-top:12px">${esc(r.aviso)}</p>` : '') + `<div class="resultados">${r.itens.map((v, i) => `<div class="res"><img src="${thumb(v.id)}" alt=""><div class="t">${esc(v.titulo)}<br><span class="muted small">${esc(v.canal)}</span></div><button data-i="${i}">Pôr na fila</button></div>`).join('')}</div>`;
      res.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => { const v = r.itens[+b.dataset.i]; adicionaPedido({ id: v.id, titulo: v.titulo, cantor, setor: $('#setorTv')?.value }); aviso('Adicionada à fila'); b.disabled = true; b.textContent = 'Na fila'; }));
    });
  } else if (abaAtual === 'ranking') {
    if (!tem('ranking')) { el.innerHTML = bloqueio('ranking') + (tem('maisCantadas') ? '' : '<div style="height:10px"></div>' + bloqueio('maisCantadas')); return; }
    const rk = ranking(F.historico);
    const cont = {}; F.historico.forEach(h => { cont[h.id] = cont[h.id] || { titulo: h.titulo, n: 0 }; cont[h.id].n++; });
    const mais = Object.values(cont).sort((a, b) => b.n - a.n).slice(0, 10);
    el.innerHTML = `<h3>Melhores notas da noite</h3>${rk.length ? `<ol class="rank">${rk.map(r => `<li><span>${esc(r.cantor)} <span class="muted small">(${r.n}x)</span></span><span>${r.media}</span></li>`).join('')}</ol>` : '<p class="muted">Ninguém cantou ainda.</p>'}
      ${setoresFirma().length ? (() => { const ps = rankSetores(F.historico); return `<h3 style="margin-top:18px">Ranking por setor</h3>${ps.length ? `<ol class="rank">${ps.map(r => `<li><span>${esc(r.setor)} <span class="muted small">(${r.n} ${r.n === 1 ? "música" : "músicas"})</span></span><span>${r.media}</span></li>`).join('')}</ol>` : '<p class="muted">Nenhum setor cantou ainda.</p>'}`; })() : ''}
      <h3 style="margin-top:18px">Mais cantadas</h3>${tem('maisCantadas') ? (mais.length ? `<ol class="rank">${mais.map(m => `<li><span>${esc(m.titulo)}</span><span>${m.n}x</span></li>`).join('')}</ol>` : '<p class="muted">Nada ainda.</p>') : bloqueio('maisCantadas')}`;
  } else if (abaAtual === 'torneio') {
    if (!tem('torneio')) { el.innerHTML = bloqueio('torneio'); return; }
    const rk = ranking(F.historico.filter(h => h.torneio));
    el.innerHTML = `<p>${F.torneio ? '<b>Torneio em andamento.</b> Só as músicas cantadas a partir de agora contam.' : 'Comece um torneio: as notas das próximas músicas valem para o pódio.'}</p>
      <div class="linha"><button id="tg">${F.torneio ? 'Encerrar e mostrar pódio' : 'Começar torneio'}</button></div>
      ${rk.length ? `<ol class="rank" style="margin-top:12px">${rk.map(r => `<li><span>${esc(r.cantor)}</span><span>${r.media}</span></li>`).join('')}</ol>` : ''}`;
    $('#tg').addEventListener('click', () => {
      if (!F.torneio) { F.historico.forEach(h => h.torneio = false); F.torneio = true; salva(); aviso('Torneio começou!'); return desenhaAba(); }
      F.torneio = false; salva(); desenhaAba();
      const t = rk.slice(0, 3);
      modal(`<h2>Pódio do torneio</h2>${t.length ? `<div class="podio">${[1,0,2].filter(i => t[i]).map(i => `<div class="p${i+1}"><span class="pos">${i+1}º</span>${esc(t[i].cantor)}<span>${t[i].media}</span></div>`).join('')}</div>` : '<p>Ninguém cantou no torneio.</p>'}`);
      canal?.postMessage({ t: 'podio', top: t });
    });
  } else if (abaAtual === 'resumo') {
    if (!tem('resumo')) { el.innerHTML = bloqueio('resumo'); return; }
    const h = F.historico, rk = ranking(h), cantores = new Set(h.map(x => x.cantor)).size;
    const min = Math.round((Date.now() - F.inicio) / 60000);
    const top = h.filter(x => x.nota != null).sort((a, b) => b.nota - a.nota)[0];
    el.innerHTML = `<div class="rank" style="display:grid;gap:6px">
      <li><span>Músicas cantadas</span><span>${h.length}</span></li><li><span>Cantores</span><span>${cantores}</span></li>
      <li><span>Tempo de festa</span><span>${Math.floor(min/60)}h ${min%60}min</span></li>
      <li><span>Maior nota</span><span>${top ? esc(top.cantor) + ' · ' + top.nota : '—'}</span></li>
      <li><span>Destaque da noite</span><span>${rk[0] ? esc(rk[0].cantor) : '—'}</span></li>
      ${setoresFirma().length ? `<li><span>Setor campeão</span><span>${rankSetores(h)[0] ? esc(rankSetores(h)[0].setor) : '—'}</span></li>` : ''}</div>
      <div class="linha" style="margin-top:14px"><button class="sec" id="copiaRes">Copiar resumo</button><button class="fant" id="nova">Começar nova festa</button></div>`;
    $('#copiaRes').addEventListener('click', () => navigator.clipboard?.writeText(`Resumo da festa: ${h.length} músicas, ${cantores} cantores. Destaque: ${rk[0]?.cantor || '—'}. Maior nota: ${top ? top.cantor + ' (' + top.nota + ')' : '—'}.`).then(() => aviso('Resumo copiado')));
    $('#nova').addEventListener('click', () => modal(`<h3>Começar nova festa?</h3><p>A fila, as notas e o resumo atuais serão apagados.</p><div class="linha"><button id="sim">Sim, começar</button><button class="sec" data-fecha>Cancelar</button></div>`, m => $('#sim', m).addEventListener('click', () => { F = festaVazia(); salva(); fechaModal(); telaFesta(); })));
  } else if (abaAtual === 'ajustes') {
    const c = cfg();
    el.innerHTML = `<form id="fa">
      ${REAL ? '' : `<label for="ch">Chave da API do YouTube (para a busca automática)</label>
      <input id="ch" value="${esc(c.chave)}" placeholder="Cole a chave aqui" autocomplete="off">
      <p class="muted small">No produto final a busca vai funcionar sozinha, sem o cliente precisar disso.</p>`}
      ${tem('marca') ? `<label for="nf">Nome da festa ou da sua marca</label><input id="nf" value="${esc(c.nomeFesta)}" placeholder="Ex.: Karaokê da Ana">
      <label for="cr">Cor principal</label><input id="cr" type="color" value="${esc(c.cor)}" style="max-width:120px;padding:4px">
      <label for="lg">Logo (imagem)</label><input id="lg" type="file" accept="image/*">` : bloqueio('marca')}
      ${tem('temas') ? `<label for="tema">Tema da festa</label><select id="tema">${Object.entries(TEMAS).map(([k, t]) => `<option value="${k}" ${(c.tema || 'padrao') === k ? 'selected' : ''}>${t.nome}</option>`).join('')}</select>
      <div id="temaExtra"></div>` : '<div style="height:10px"></div>' + bloqueio('temas')}
      ${tem('nota') ? `<label><input type="checkbox" id="usaMic" ${c.mic ? 'checked' : ''} style="width:auto;min-height:0;margin-right:8px">Nota pelo microfone (mede a voz de quem canta)</label>
      <p class="muted small">Use um microfone ligado neste computador. Na primeira vez o navegador pede permissão. Sem microfone, a nota continua sendo uma brincadeira.</p>` : ''}
      ${tem('duetoLivre') ? `<div class="card" style="background:var(--bg);margin-top:16px"><b>Dueto deste mês</b><p id="cotaTxt" class="small">Carregando…</p><button type="button" class="sec" id="maisDuo">Liberar mais 10 celulares (R$ 5)</button><p class="muted small">Cada celular que liga o dueto conta uma vez por mês.</p></div>` : ''}
      ${tem('limite') ? `<label for="lm">Máximo de músicas por pessoa na fila (0 = sem limite)</label><input id="lm" type="number" min="0" max="20" value="${+c.limite || 0}" style="max-width:120px">` : '<div style="height:10px"></div>' + bloqueio('limite')}
      <p style="margin-top:16px"><button>Salvar ajustes</button></p></form>`;
    if (tem('temas')) {
      const extra = () => { const t = TEMAS[$('#tema').value], box = $('#temaExtra'); box.innerHTML = t.campo ? `<label for="hom">${t.campo}</label><input id="hom" value="${esc(c.homenageado || '')}" placeholder="${t.exemplo}">` + ($('#tema').value === 'firma' ? `<label for="set">Setores ou equipes (separados por vírgula)</label><input id="set" value="${esc(c.setores || '')}" placeholder="Ex.: Vendas, Financeiro, Cozinha"><p class="muted small">Cada convidado escolhe o setor no celular, e aparece o ranking por setor.</p>` : '') : ''; };
      $('#tema').addEventListener('change', extra); extra();
    }
    if (tem('duetoLivre')) {
      carregaCota().then(q => { const t = $('#cotaTxt'); if (t) t.textContent = `${q.aparelhos.size} de ${q.limite} celulares usados em ${q.mes.split('-').reverse().join('/')}.`; });
      $('#maisDuo').addEventListener('click', e => { e.target.disabled = true; e.target.textContent = 'Abrindo o pagamento…'; compraExtra().finally(() => { e.target.disabled = false; e.target.textContent = 'Liberar mais 10 celulares (R$ 5)'; }); });
    }
    $('#fa').addEventListener('submit', async e => {
      e.preventDefault();
      const n = { ...c, chave: $('#ch')?.value.trim() ?? c.chave };
      if (tem('marca')) { n.nomeFesta = $('#nf').value.trim(); n.cor = $('#cr').value; const f = $('#lg').files[0]; if (f) n.logo = await reduz(f, 200); }
      if (tem('limite')) n.limite = Math.max(0, Math.min(20, +$('#lm').value || 0));
      if (tem('temas')) { n.tema = $('#tema').value; n.homenageado = ($('#hom')?.value || '').trim().slice(0, 60); if ($('#set')) n.setores = $('#set').value.slice(0, 300); }
      if (tem('nota')) {
        n.mic = $('#usaMic').checked;
        if (n.mic && !(await ligaMic())) { n.mic = false; aviso('Não consegui usar o microfone. Confira a permissão do navegador.'); }
        else if (n.mic) aviso('Microfone ligado! A nota agora mede a voz.');
      }
      ls.set('pk_cfg', n); aviso('Ajustes salvos'); telaFesta(); transmite();
    });
  }
}
function modal(html, liga) {
  const m = $('#modal'), c = $('#modalc');
  c.innerHTML = html + (html.includes('data-fecha') ? '' : '<p style="margin-top:16px"><button class="sec" data-fecha>Fechar</button></p>');
  m.classList.add('on');
  c.querySelectorAll('[data-fecha]').forEach(b => b.addEventListener('click', fechaModal));
  liga?.(c);
}
function fechaModal() { $('#modal')?.classList.remove('on'); }

function reduz(arquivo, lado) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(arquivo);
    img.onload = () => { const k = Math.min(1, lado / Math.max(img.width, img.height)), cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); res(cv.toDataURL('image/jpeg', .8)); };
    img.onerror = rej; img.src = url;
  });
}

/* ---------- Tela do público (2ª TV) ---------- */
function telaPublico() {
  app.innerHTML = `<main class="publico"><div><p class="muted" id="pnome"></p><p class="muted">Cantando agora</p><h1 id="pag">Aguardando…</h1><p id="ptit" style="font-size:clamp(18px,2.4vw,34px)"></p>
    <h3 style="margin-top:4vh">Próximos</h3><ol class="prox" id="pprox"></ol></div>
    <div style="text-align:center"><div class="qr" id="pqr" style="margin:0 auto"></div><h2 style="margin-top:16px">Peça sua música!</h2><p class="muted">Aponte a câmera do celular</p></div></main>
    <div class="modal" id="modal"><div class="card" id="modalc" style="text-align:center"></div></div>`;
  const pinta = d => {
    document.documentElement.style.setProperty('--cor', d.cfg?.cor || '#ff5a5f');
    $('#pnome').textContent = d.cfg?.nomeFesta || '';
    $('#pag').textContent = d.est.tocando ? d.est.tocando.cantor : 'Aguardando…';
    $('#ptit').textContent = d.est.tocando ? d.est.tocando.titulo : '';
    $('#pprox').innerHTML = d.est.fila.map(m => `<li>${esc(m.cantor)} — <span class="muted">${esc(m.titulo)}</span></li>`).join('');
    if (d.sala && pinta.sala !== d.sala) { pinta.sala = d.sala; $('#pqr').innerHTML = qrImg(location.origin + location.pathname + '?sala=' + encodeURIComponent(d.sala)); }
  };
  const ini = ls.get('pk_festa', null); if (ini) pinta({ est: { tocando: ini.tocando, fila: ini.fila.slice(0, 8) }, cfg: cfg(), sala: ls.get('pk_sala', null) });
  canal && (canal.onmessage = e => {
    const d = e.data;
    if (d.t === 'estado') pinta(d);
    if (d.t === 'nota') { const l = d.lista || [{ cantor: d.cantor, nota: d.nota }]; modal(`<div class="duo">${l.map(n => `<div><p style="font-size:28px;margin:0">${esc(n.cantor)}</p><div class="nota">${+n.nota}</div></div>`).join('')}</div>`); setTimeout(fechaModal, 6000); }
    if (d.t === 'podio') { const t = d.top || []; modal(`<h2>Pódio</h2><div class="podio">${[1,0,2].filter(i => t[i]).map(i => `<div class="p${i+1}"><span class="pos">${i+1}º</span>${esc(t[i].cantor)}<span>${+t[i].media}</span></div>`).join('')}</div>`); setTimeout(fechaModal, 15000); }
  });
}

/* ---------- Modo dueto (celular de cada cantor) ---------- */
const TEXTO_DUETO = 'No modo dueto, cada cantor usa o próprio celular para ganhar a sua nota. Deixe o celular perto de você enquanto canta: ele só escuta a sua voz para o sistema dar a nota. O som não sai no celular, continua saindo na TV e no microfone da festa. Cada cantor precisa ter a própria conta com o Microfone sem Fio ou o Microfone de Auditório.';
function modoDueto(conexao, meuNome) {
  let ligado = false, festaTem = false, livre = false, uidAtual = null, cantando = null, trava = null;
  const box = () => $('#duo');
  const envia = d => { const c = conexao(); if (c?.open) c.send(d); };
  let aparelho = ls.get('pk_aparelho', null);
  if (!aparelho) { aparelho = 'ap-' + (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now()); ls.set('pk_aparelho', aparelho); }
  let negado = false;
  const pode = () => !REAL || livre || (U?.pacote && PACOTES[U.pacote]?.recursos.includes('dueto'));
  function desenha() {
    const el = box(); if (!el || !festaTem) return;
    el.hidden = false;
    const tit = `<h3 style="margin-top:0">Modo dueto</h3>`;
    const texto = livre ? TEXTO_DUETO.replace(/ Cada cantor precisa.*$/, ' Aqui o dueto é liberado para todos.') : TEXTO_DUETO;
    if (REAL && !U && !livre) {
      el.innerHTML = tit + `<p class="small">${texto}</p>
        <form id="duoLogin"><label for="duoEmail">E-mail da sua conta</label><input id="duoEmail" type="email" autocomplete="email" required>
        <label for="duoSenha">Senha</label><input id="duoSenha" type="password" autocomplete="current-password" required>
        <button style="margin-top:10px">Entrar para cantar em dueto</button></form>`;
      $('#duoLogin').addEventListener('submit', async e => {
        e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true;
        const { error } = await sb.auth.signInWithPassword({ email: $('#duoEmail').value.trim(), password: $('#duoSenha').value });
        if (error) { b.disabled = false; return aviso('E-mail ou senha incorretos.'); }
        await carregaUsuario(); desenha();
      });
      return;
    }
    if (!pode()) {
      el.innerHTML = tit + `<p class="small">${TEXTO_DUETO}</p><p>Sua conta${U?.pacote ? ` tem o ${esc(PACOTES[U.pacote].nome)}` : ' ainda não tem pacote'}. Para cantar em dueto, ela precisa do Microfone sem Fio.</p>
        <a class="btn" href="${location.pathname}#comprar-diamante">Fazer upgrade</a>`;
      return;
    }
    if (negado) {
      el.innerHTML = tit + `<p>O dueto desta casa chegou ao limite de celulares deste mês. Avise a equipe do bar para liberar mais.</p><button id="duoDeNovo" class="sec">Tentar de novo</button>`;
      $('#duoDeNovo').addEventListener('click', () => { negado = false; ligado ? envia({ t: 'dueto', nome: meuNome() || 'Convidado', aparelho }) : 0; desenha(); });
      return;
    }
    if (!ligado) {
      el.innerHTML = tit + `<p class="small">${texto}</p><button id="duoMic">Ligar o microfone do celular</button>`;
      $('#duoMic').addEventListener('click', async () => {
        const nome = meuNome(); if (!nome) return;
        if (!(await ligaMic())) return aviso('Não consegui usar o microfone. Libere a permissão no navegador.');
        ligado = true; envia({ t: 'dueto', nome, aparelho, setor: $('#setor')?.value || '' }); desenha();
      });
      return;
    }
    if (cantando && cantando === uidAtual) {
      el.innerHTML = tit + `<p><b>Ouvindo você cantar…</b></p><p class="small muted">Deixe o celular perto de você e com a tela ligada. A nota aparece na TV no fim da música.</p>`;
      return;
    }
    el.innerHTML = tit + (uidAtual
      ? `<p class="small">Vai cantar a música que está tocando agora? Toque no botão logo no começo.</p><button id="duoCanta">Vou cantar esta!</button>`
      : `<p class="small">Microfone pronto. Quando a sua música começar, toque em "Vou cantar esta!".</p>`);
    $('#duoCanta')?.addEventListener('click', async () => {
      cantando = uidAtual; comecaOuvir(true);
      envia({ t: 'dueto', nome: meuNome() || 'Convidado', aparelho, setor: $('#setor')?.value || '' }); envia({ t: 'cantando', uid: cantando });
      try { trava = await navigator.wakeLock?.request('screen'); } catch {}
      desenha();
    });
  }
  return {
    estado(d) {
      if (d.dueto !== undefined) { festaTem = !!d.dueto; livre = !!d.duetoLivre; }
      const uid = d.est?.tocando?.uid || null;
      if (uid !== uidAtual) { if (cantando && cantando !== uid) { notaDoMic(true); cantando = null; } uidAtual = uid; }
      desenha();
    },
    negado() { negado = true; cantando = null; notaDoMic(true); desenha(); },
    fim(d) {
      if (!cantando || d.uid !== cantando) return;
      const nota = notaDoMic(true); cantando = null;
      try { trava?.release(); } catch {} trava = null;
      if (nota != null) { envia({ t: 'notaVoz', nota }); aviso(`Sua nota: ${nota}`); }
      else aviso('Não deu para ouvir o suficiente para dar nota.');
      desenha();
    }
  };
}

/* ---------- Celular do convidado ---------- */
function telaCelular(sala) {
  const eu = ls.get('pk_eu', { nome: '', foto: '' });
  app.innerHTML = `<main class="cel">
    <div class="marca" style="margin-bottom:12px">${mic}<span id="cnome">Palco Karaokê</span></div>
    <div class="status" id="cst">Conectando à festa…</div>
    <div class="card" id="agoraCel"><span class="muted small">Cantando agora</span><div id="cag"><b>—</b></div></div>
    <div class="card" id="duo" style="margin-top:12px" hidden></div>
    <form id="fn" class="card" style="margin-top:12px">
      <label for="nome" style="margin-top:0">Seu nome</label><input id="nome" value="${esc(eu.nome)}" placeholder="Como vão te chamar no palco" required>
      <div id="setorBox" hidden><label for="setor">Seu setor</label><select id="setor"></select></div>
      <div id="fotoBox" hidden><label for="foto">Sua foto (opcional)</label><div class="linha"><img class="foto-prev" id="fprev" alt="" ${eu.foto ? `src="${esc(eu.foto)}"` : ''}><input id="foto" type="file" accept="image/*" style="flex:1"></div></div>
    </form>
    <form id="fb" class="card" style="margin-top:12px">
      <label for="q" style="margin-top:0">Qual música?</label>
      <div class="linha"><input id="q" placeholder="Música, cantor ou link do YouTube" style="flex:1 1 200px" required><button>Buscar</button></div>
      <div id="res"></div>
    </form>
    <div class="card" style="margin-top:12px"><h3>Fila</h3><ol id="cfila" class="small"></ol></div>
  </main>`;
  let conn, foto = eu.foto;
  const st = (t, ok) => { const s = $('#cst'); s.textContent = t; s.className = 'status' + (ok ? ' ok' : ''); };
  const guarda = () => ls.set('pk_eu', { nome: $('#nome').value.trim(), foto });
  $('#nome').addEventListener('change', guarda);
  $('#foto').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; foto = await reduz(f, 160); $('#fprev').src = foto; guarda(); });
  const pede = (id, titulo) => {
    const nome = $('#nome').value.trim(); if (!nome) { $('#nome').focus(); aviso('Escreva seu nome primeiro'); return false; }
    guarda(); if (!conn?.open) { aviso('Sem conexão com a festa'); return false; }
    conn.send({ t: 'pedido', id, titulo, cantor: nome, foto, setor: $('#setor').value }); return true;
  };
  $('#fb').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('#q').value.trim(), id = idDoLink(q);
    if (id && q.length > 11) { if (pede(id, '')) $('#q').value = ''; return; }
    if (!conn?.open) return aviso('Sem conexão com a festa');
    $('#res').innerHTML = '<p class="muted">Buscando…</p>';
    conn.send({ t: 'busca', q });
  });
  const esperando = {};
  ligaSugestoes($('#q'), q => new Promise(res => { if (!conn?.open) return res([]); esperando[q] = res; conn.send({ t: 'sugere', q }); setTimeout(() => { if (esperando[q]) { delete esperando[q]; res([]); } }, 3000); }), () => $('#fb').requestSubmit());
  const Duo = modoDueto(() => conn, () => { const n = $('#nome').value.trim(); if (!n) { $('#nome').focus(); aviso('Escreva seu nome primeiro'); } else guarda(); return n; });
  if (typeof Peer === 'undefined') return st('Não foi possível conectar. Verifique a internet.');
  const p = new Peer();
  p.on('open', () => {
    conn = p.connect(sala, { reliable: true });
    conn.on('open', () => st('Conectado à festa! Escolha sua música.', true));
    conn.on('close', () => st('A festa foi desconectada. Recarregue a página.'));
    conn.on('data', d => {
      if (d.t === 'estado') {
        if (d.festa) $('#cnome').textContent = d.festa;
        if (d.foto) $('#fotoBox').hidden = false;
        if (Array.isArray(d.setores) && d.setores.length) { const sel = $('#setor'), atual = sel.value || ls.get('pk_setor', ''); sel.innerHTML = d.setores.map(x => `<option ${x === atual ? 'selected' : ''}>${esc(x)}</option>`).join(''); $('#setorBox').hidden = false; sel.onchange = () => ls.set('pk_setor', sel.value); }
        $('#cag').innerHTML = d.est.tocando ? `<b>${esc(d.est.tocando.cantor)}</b> — ${esc(d.est.tocando.titulo)}` : '<b>—</b>';
        $('#cfila').innerHTML = d.est.fila.length ? d.est.fila.map(m => `<li>${esc(m.cantor)} — ${esc(m.titulo)}</li>`).join('') : '<li class="muted">Fila vazia. Seja o primeiro!</li>';
      }
      if (d.t === 'estado') Duo.estado(d);
      if (d.t === 'fim') Duo.fim(d);
      if (d.t === 'sugestoes' && esperando[d.q]) { esperando[d.q](Array.isArray(d.itens) ? d.itens.map(String) : []); delete esperando[d.q]; }
      if (d.t === 'duetoNegado') Duo.negado();
      if (d.t === 'ok') aviso(`Pedido feito! Você é o ${d.posicao}º da fila.`);
      if (d.t === 'erro') aviso(d.msg);
      if (d.t === 'resultados') {
        const r = $('#res');
        if (d.semChave) { r.innerHTML = `<p class="muted small" style="margin-top:10px"><a href="https://www.youtube.com/results?search_query=${encodeURIComponent(d.q + ' karaoke')}" target="_blank" rel="noopener">Abra a busca no YouTube</a>, toque em Compartilhar › Copiar link no vídeo e cole o link aqui em cima.</p>`; return; }
        if (d.erro) { r.innerHTML = `<p class="muted">${esc(d.erro)}</p>`; return; }
        const it = Array.isArray(d.itens) ? d.itens : [];
        r.innerHTML = (d.aviso ? `<p class="muted small" style="margin-top:10px">${esc(d.aviso)}</p>` : '') + `<div class="resultados">${it.map((v, i) => `<div class="res"><img src="${thumb(v.id)}" alt=""><div class="t">${esc(v.titulo)}</div><button type="button" data-i="${i}">Quero cantar</button></div>`).join('')}</div>`;
        r.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => { const v = it[+b.dataset.i]; if (pede(v.id, v.titulo)) { b.disabled = true; b.textContent = 'Pedido!'; } }));
      }
    });
  });
  p.on('error', e => st(e.type === 'peer-unavailable' ? 'A festa não está aberta agora. Peça para abrirem a tela da festa.' : 'Problema de conexão: ' + e.type));
}

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
ligaPixel();
carregaUsuario().finally(rota);
}
