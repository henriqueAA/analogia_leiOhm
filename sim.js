/* =============================================================
   A FROTA DE CAMINHÕES — circuito em série
   Analogia logística para tensão, corrente e energia.

   caminhão        -> pacote de carga (q)
   caixa           -> energia (ΔE)
   caixas/caminhão -> tensão (V = ΔE/q)
   caminhões/s     -> corrente (I)
   caixas/s        -> potência (P = V·I)

   DECISÕES DE MODELAGEM (ver aba "Considerações"):

   1. Espaçamento e velocidade dos caminhões são CONSTANTES. Num condutor a
      densidade de portadores é fixa; deixar a frota adensar ou acelerar
      ensinaria "mais corrente = mais cargas no fio". O único controle de
      ritmo é a escala de tempo, que é câmera lenta e nada mais.

   2. Não há valor absoluto de resistência. A analogia é qualitativa: define-se
      apenas a PROPORÇÃO da cobrança entre as duas lojas.

   3. A tensão aparece sempre como DIFERENÇA. Cada trecho da via é rotulado com
      a carga que o caminhão leva ali, e sob cada loja há um medidor que mostra
      "antes − depois". Não existe rótulo de tensão num ponto isolado.
   ============================================================= */
(function () {
  'use strict';

  // ---------- Constantes da cena ----------
  var ESPACO_BASE = 128;   // distância entre caminhões, em unidades base (FIXA)
  var VEL_BASE = 92;       // velocidade dos caminhões, unidades base/s (FIXA)
  var CAIXAS_COLS = 6;     // 6 x 4 = 24 caixas = tensão máxima de 24 V
  var CAIXAS_ROWS = 4;
  var V_LIM = CAIXAS_COLS * CAIXAS_ROWS;

  // Medidas dos prédios em unidades BASE, multiplicadas por geo.esc.
  var FAB = { w: 88, h: 96, doca: 14, telhado: 18 };
  var LOJA = { w: 168, h: 88, doca: 14 };   // h dá folga entre o texto e a vitrine

  var CORES = ['#e8543f', '#7b52d3'];

  // ---------- Estado ----------
  var state = {
    V: 9,          // caixas por caminhão
    propA: 40,     // % das caixas que fica na loja A
    tempo: 1,      // escala de tempo da animação (só exibição)
    pausado: false,
    unidades: true
  };

  // =============================================================
  // 1. MODELO — repartição das caixas
  // =============================================================

  // Inteiros que fecham por construção: nA + nB = V. Sem arredondamento
  // independente, a soma na tela nunca contradiz o que saiu da indústria.
  function resolver(s) {
    var V = Math.max(0, Math.min(V_LIM, Math.round(s.V)));
    var nA = Math.round(V * s.propA / 100);
    var nB = V - nA;
    return {
      V: V,
      lojas: [
        { i: 0, nome: 'Loja A', caixas: nA, pct: s.propA },
        { i: 1, nome: 'Loja B', caixas: nB, pct: 100 - s.propA }
      ]
    };
  }

  // =============================================================
  // 2. GEOMETRIA — o circuito como um trajeto percorrível
  // =============================================================

  function criarRota(pts) {
    var segs = [], cum = [0];
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var dx = b.x - a.x, dy = b.y - a.y;
      var len = Math.hypot(dx, dy);
      segs.push({ a: a, b: b, len: len, ang: Math.atan2(dy, dx) });
      cum.push(cum[i] + len);
    }
    return { pts: pts, segs: segs, cum: cum, total: cum[cum.length - 1], rampas: [] };
  }

  function sDe(rota, seg, off) { return rota.cum[seg] + off; }

  function pontoEm(rota, s) {
    var t = s % rota.total;
    if (t < 0) t += rota.total;
    var i = 0;
    while (i < rota.segs.length - 1 && t > rota.cum[i + 1]) i++;
    var seg = rota.segs[i];
    var u = seg.len ? (t - rota.cum[i]) / seg.len : 0;
    return {
      x: seg.a.x + (seg.b.x - seg.a.x) * u,
      y: seg.a.y + (seg.b.y - seg.a.y) * u,
      ang: seg.ang
    };
  }

  function construirGeometria(W, H, c) {
    var esc = Math.max(0.6, Math.min(2.2, Math.min(W / 900, H / 560)));
    var mX = 56 * esc, mT = 58 * esc;
    var x0 = mX, x1 = Math.max(mX + 260 * esc, W - mX);
    var passo = (x1 - x0) / 3;

    // Em tela estreita as duas caixas de leitura não cabem lado a lado: elas
    // passam a ser escalonadas em duas alturas, e o rodapé precisa de folga.
    // A medida usa o PIOR caso (dois dígitos e volts) para que a decisão não
    // mude a cada toque nos controles — layout estável vale mais que um pixel.
    var empilhar = larguraTexto('= 24 caixas por caminhão   (24 V)', 13 * esc, 800) +
      26 * esc > passo - 8 * esc;

    var mB = (empilhar ? 160 : 118) * esc;   // mB reserva os medidores
    var yTop = mT, yBot = Math.max(mT + 220 * esc, H - mB);
    var meiaPista = 16 * esc;

    // Desce pela esquerda (carrega), entrega no rodapé, sobe e volta vazio.
    var rota = criarRota([
      { x: x0, y: yTop }, { x: x0, y: yBot },
      { x: x1, y: yBot }, { x: x1, y: yTop }
    ]);
    rota.sBateria = sDe(rota, 0, rota.segs[0].len / 2);

    // Indústria: dentro do anel, com o portão virado para a via de descida.
    var yBat = (yTop + yBot) / 2;
    var bateria = {
      x: x0, y: yBat, esc: esc,
      bx: x0 + meiaPista + FAB.doca * esc,
      by: yBat - FAB.h * esc / 2
    };

    // Duas lojas, sempre. Ficam dentro do anel, em pé sobre a via de entregas.
    var wLoja = Math.max(56, Math.min(LOJA.w, (passo - 16 * esc) / esc));
    var lojas = [];
    for (var i = 0; i < 2; i++) {
      var xl = x0 + passo * (i + 1);
      lojas.push({
        i: i, x: xl, y: yBot, esc: esc,
        w: wLoja, h: LOJA.h, doca: LOJA.doca,
        compacto: wLoja < 140,
        s: sDe(rota, 1, xl - x0)
      });
    }

    // Trechos da via: cada um carrega um rótulo com a carga do caminhão ALI.
    // É esse contraste entre trechos que dá sentido à "queda" em cada loja.
    var trechos = [
      { x: (x0 + lojas[0].x) / 2, y: yBot, ordem: 0 },
      { x: (lojas[0].x + lojas[1].x) / 2, y: yBot, ordem: 1 },
      { x: (lojas[1].x + x1) / 2, y: yBot, ordem: 2 },
      { x: (x0 + x1) / 2, y: yTop, ordem: 2 }
    ];

    // Ponto de referência: o TERMINAL NEGATIVO da fonte — na via de descida,
    // logo antes da doca, onde o caminhão vazio chega à indústria. Todo o
    // retorno (topo, lateral direita) está nesse mesmo potencial, porque a via
    // não cobra nada; ancorar a marca no próprio terminal é o que torna o
    // desenho fiel ao circuito. O zero é uma ESCOLHA, e precisa ficar visível.
    var refer = { x: x0, y: yBat - 52 * esc, esc: esc };

    return {
      rota: rota, lojas: lojas, bateria: bateria, trechos: trechos,
      refer: refer, esc: esc, x0: x0, x1: x1, yTop: yTop, yBot: yBot,
      empilhar: empilhar
    };
  }

  // A carga de um caminhão é função PURA da posição dele no trajeto: sobe na
  // indústria, cai em cada loja. Não acumula erro ao longo do tempo.
  function atualizarRampas(g, c) {
    var meia = 28 * g.esc;
    var rampas = [{ s0: g.rota.sBateria - meia, s1: g.rota.sBateria + meia, carrega: true }];

    g.lojas.forEach(function (loja, i) {
      loja.caixas = c.lojas[i].caixas;
      rampas.push({ s0: loja.s - meia, s1: loja.s + meia, tira: loja.caixas });
    });

    rampas.sort(function (a, b) { return a.s0 - b.s0; });
    var atual = 0;
    rampas.forEach(function (r) {
      r.de = atual;
      r.para = r.carrega ? c.V : Math.max(0, atual - r.tira);
      atual = r.para;
    });
    g.rota.rampas = rampas;

    // Carga do caminhão em cada trecho, para os rótulos da via.
    var cargas = [c.V, c.V - c.lojas[0].caixas, 0];
    g.trechos.forEach(function (t) { t.caixas = cargas[t.ordem]; });
  }

  function cargaEm(rota, s) {
    var val = 0;
    for (var i = 0; i < rota.rampas.length; i++) {
      var r = rota.rampas[i];
      if (s < r.s0) return val;
      if (s <= r.s1) return r.de + (r.para - r.de) * (s - r.s0) / (r.s1 - r.s0);
      val = r.para;
    }
    return val;
  }

  // =============================================================
  // 3. DESENHO
  // =============================================================

  var canvas = document.getElementById('canvas');
  var ctx = canvas.getContext('2d');
  var W = 0, H = 0;

  function rrect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function texto(str, x, y, o) {
    o = o || {};
    ctx.font = (o.peso || 600) + ' ' + (o.tam || 12) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = o.cor || '#1d2733';
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function larguraTexto(str, tam, peso) {
    ctx.font = (peso || 600) + ' ' + tam + 'px "Segoe UI", system-ui, sans-serif';
    return ctx.measureText(str).width;
  }

  function desenharVia(g) {
    var esc = g.esc, p = g.rota.pts;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p[0].x, p[0].y);
    for (var i = 1; i < p.length; i++) ctx.lineTo(p[i].x, p[i].y);
    ctx.closePath();
    ctx.lineWidth = 32 * esc; ctx.strokeStyle = '#9fadbf'; ctx.stroke();
    ctx.lineWidth = 28 * esc; ctx.strokeStyle = '#c9d4e0'; ctx.stroke();
    ctx.setLineDash([9 * esc, 13 * esc]);
    ctx.lineWidth = 2 * esc; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
    ctx.setLineDash([]);
  }

  // A indústria: galpão de telhado dentado, chaminés e portão de carregamento
  // virado para a via. Ela CARREGA caminhões que chegam vazios; não os fabrica.
  function desenharFabrica(g, c) {
    var b = g.bateria, esc = g.esc;

    ctx.fillStyle = '#b9c4d2';
    ctx.fillRect(b.x, b.y - 18 * esc, b.bx - b.x, 36 * esc);

    ctx.save();
    ctx.translate(b.bx, b.by);
    ctx.scale(esc, esc);

    var w = FAB.w, h = FAB.h, tel = FAB.telhado, hb = h - tel, cx = w / 2;

    ctx.fillStyle = 'rgba(120,140,165,.18)';
    [[26, -20, 7], [36, -29, 5.5], [45, -23, 4]].forEach(function (p) {
      ctx.beginPath(); ctx.arc(p[0], p[1], p[2], 0, 6.2832); ctx.fill();
    });

    ctx.fillStyle = '#3a5a80';
    ctx.fillRect(23, -14, 8, tel + 14);
    ctx.fillRect(35, -7, 7, tel + 7);
    ctx.fillStyle = '#8fa6c0';
    ctx.fillRect(22, -14, 10, 3);
    ctx.fillRect(34, -7, 9, 3);

    ctx.fillStyle = 'rgba(20,35,60,.16)';
    rrect(3, tel + 5, w, hb, 8); ctx.fill();
    rrect(0, tel, w, hb, 8);
    ctx.fillStyle = '#2f4a6d'; ctx.fill();

    var dentes = 3, dw = w / dentes;
    for (var i = 0; i < dentes; i++) {
      var dx = i * dw;
      ctx.beginPath();
      ctx.moveTo(dx, tel);
      ctx.lineTo(dx, 3);
      ctx.lineTo(dx + dw, tel);
      ctx.closePath();
      ctx.fillStyle = '#24405f'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(dx + 2.5, tel - 3);
      ctx.lineTo(dx + 2.5, 7);
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(190,215,245,.42)'; ctx.stroke();
    }

    rrect(6, tel + 5, w - 12, 15, 4);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
    texto('INDÚSTRIA', cx, tel + 16, { tam: 9.5, cor: '#dbe7f7', peso: 800 });

    texto(fmtNum(c.V), cx, tel + hb * 0.56, { tam: 22, cor: '#ffffff', peso: 800 });
    texto(c.V === 1 ? 'caixa por caminhão' : 'caixas por caminhão', cx, tel + hb * 0.73,
      { tam: 9, cor: 'rgba(255,255,255,.82)', peso: 700 });
    if (state.unidades) {
      texto('(' + fmtNum(c.V) + ' V)', cx, tel + hb * 0.92,
        { tam: 10.5, cor: 'rgba(255,255,255,.66)', peso: 700 });
    }

    ctx.fillStyle = '#8fa6c0';
    ctx.fillRect(0, h / 2 - 14, 7, 28);
    ctx.fillStyle = 'rgba(20,35,60,.35)';
    ctx.fillRect(1, h / 2 - 11, 5, 22);

    ctx.restore();
  }

  // A loja: toldo listrado, vitrines e porta virada para a via. Mostra a fatia
  // da cobrança e quantas caixas ficam ali — nunca um valor de resistência.
  function desenharLoja(loja, c) {
    var dados = c.lojas[loja.i];
    var cor = CORES[loja.i % CORES.length];
    var esc = loja.esc, w = loja.w, h = loja.h;
    var pulso = loja.pulso || 0;
    var i;

    ctx.fillStyle = '#b9c4d2';
    ctx.fillRect(loja.x - 13 * esc, loja.y - loja.doca * esc, 26 * esc, loja.doca * esc + 2);

    ctx.save();
    ctx.translate(loja.x - w * esc / 2, loja.y - (loja.doca + h) * esc);
    ctx.scale(esc, esc);

    var toldo = loja.compacto ? 22 : 26;
    var cx = w / 2;

    ctx.fillStyle = 'rgba(20,35,60,.14)';
    rrect(3, 5, w, h, 8); ctx.fill();

    rrect(0, 0, w, h, 8);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#d5dce6'; ctx.stroke();

    var onda = 5;
    ctx.save();
    rrect(0, 0, w, h, 8); ctx.clip();
    ctx.fillStyle = cor;
    ctx.fillRect(0, 0, w, toldo);
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    for (i = 0; i < w; i += 22) ctx.fillRect(i, 0, 11, toldo);
    ctx.fillStyle = '#ffffff';
    for (i = 0; i < Math.ceil(w / (onda * 2)); i++) {
      ctx.beginPath();
      ctx.arc(onda + i * onda * 2, toldo, onda, 0, Math.PI);
      ctx.fill();
    }
    ctx.restore();

    texto(dados.nome.toUpperCase(), cx, toldo - 9,
      { tam: loja.compacto ? 11 : 13, cor: '#ffffff', peso: 800 });

    // fatia da cobrança — é isto que se controla, não um valor em ohms
    texto(fmtNum(dados.pct) + '% da cobrança', cx, toldo + 19,
      { tam: loja.compacto ? 11 : 12.5, cor: '#1d2733', peso: 800 });

    var l2 = fmtNum(dados.caixas) + (dados.caixas === 1 ? ' caixa' : ' caixas') + ' por caminhão';
    texto(l2, cx, toldo + 35, { tam: loja.compacto ? 10 : 11, cor: '#5b6878', peso: 600 });

    // frente da loja: vitrines que acendem na entrega, e a porta para a via
    var bh = 18, yv = h - bh;
    ctx.fillStyle = 'rgba(245,165,36,' + (0.18 + 0.62 * pulso) + ')';
    ctx.fillRect(10, yv, cx - 26, bh - 4);
    ctx.fillRect(cx + 16, yv, cx - 26, bh - 4);
    ctx.strokeStyle = '#d5dce6'; ctx.lineWidth = 1;
    ctx.strokeRect(10, yv, cx - 26, bh - 4);
    ctx.strokeRect(cx + 16, yv, cx - 26, bh - 4);

    ctx.fillStyle = '#2f4a6d';
    rrect(cx - 12, yv - 3, 24, bh + 3, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fillRect(cx + 5, yv + 7, 2.5, 4);

    ctx.restore();
  }

  // Pastilha na via: quantas caixas o caminhão leva NAQUELE trecho.
  function desenharTrechos(g) {
    var esc = g.esc;
    g.trechos.forEach(function (t) {
      var vazio = t.caixas === 0;
      var str = vazio ? 'vazios' : fmtNum(t.caixas) + (t.caixas === 1 ? ' caixa' : ' caixas');
      var tam = 11.5 * esc;
      var larg = larguraTexto(str, tam, 800) + 22 * esc;
      var alt = 20 * esc;

      ctx.fillStyle = vazio ? '#eef2f7' : '#ffffff';
      ctx.strokeStyle = vazio ? '#b9c4d2' : '#9fadbf';
      ctx.lineWidth = 1.4 * esc;
      rrect(t.x - larg / 2, t.y - alt / 2, larg, alt, alt / 2);
      ctx.fill(); ctx.stroke();

      texto(str, t.x, t.y + 4 * esc,
        { tam: tam, cor: vazio ? '#7a879a' : '#1d2733', peso: 800 });
    });
  }

  // Medidor sob cada loja: a tensão aparece como DIFERENÇA entre os dois lados,
  // com as pontas de prova na via — nunca como rótulo de um ponto só.
  function desenharMedidores(g, c) {
    var esc = g.esc;
    var antes = c.V;

    g.lojas.forEach(function (loja, i) {
      var depois = antes - c.lojas[i].caixas;
      var d = Math.min(46, loja.w / 2 + 12) * esc;
      var yProbe = loja.y + 18 * esc;
      var alt = 44 * esc;
      // Em tela estreita a segunda leitura desce uma linha, para não invadir
      // a primeira. Uma haste liga a caixa às pontas de prova.
      var yCaixa = loja.y + 34 * esc + (g.empilhar && i ? alt + 10 * esc : 0);

      ctx.strokeStyle = '#8f9cad';
      ctx.lineWidth = 1.4 * esc;
      ctx.setLineDash([4 * esc, 4 * esc]);
      [-d, d].forEach(function (dx) {
        ctx.beginPath();
        ctx.moveTo(loja.x + dx, loja.y);
        ctx.lineTo(loja.x + dx, yProbe);
        ctx.lineTo(loja.x + (dx < 0 ? -1 : 1) * 4 * esc, yProbe);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      [-d, d].forEach(function (dx) {
        ctx.beginPath();
        ctx.arc(loja.x + dx, loja.y, 4 * esc, 0, 6.2832);
        ctx.fillStyle = '#4b5b6e'; ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6 * esc; ctx.stroke();
      });

      var linha1 = fmtNum(antes) + ' antes  −  ' + fmtNum(depois) + ' depois';
      var linha2 = '= ' + fmtNum(c.lojas[i].caixas) +
        (c.lojas[i].caixas === 1 ? ' caixa' : ' caixas') + ' por caminhão' +
        (state.unidades ? '   (' + fmtNum(c.lojas[i].caixas) + ' V)' : '');
      var larg = Math.max(
        larguraTexto(linha1, 10.5 * esc, 600),
        larguraTexto(linha2, 13 * esc, 800)
      ) + 26 * esc;

      // A caixa segue a loja, mas nunca sai da tela.
      var xCaixa = Math.max(4 * esc, Math.min(W - larg - 4 * esc, loja.x - larg / 2));
      var xTexto = xCaixa + larg / 2;

      if (yCaixa > loja.y + 40 * esc) {
        ctx.strokeStyle = '#8f9cad';
        ctx.lineWidth = 1.4 * esc;
        ctx.setLineDash([4 * esc, 4 * esc]);
        ctx.beginPath();
        ctx.moveTo(loja.x, yProbe);
        ctx.lineTo(loja.x, yCaixa);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = CORES[i % CORES.length];
      ctx.lineWidth = 1.6 * esc;
      rrect(xCaixa, yCaixa, larg, alt, 8 * esc);
      ctx.fill(); ctx.stroke();

      texto(linha1, xTexto, yCaixa + 16 * esc, { tam: 10.5 * esc, cor: '#7a879a', peso: 600 });
      texto(linha2, xTexto, yCaixa + 34 * esc, { tam: 13 * esc, cor: '#1d2733', peso: 800 });

      antes = depois;
    });
  }

  // Marca do zero: só o símbolo, no terminal negativo da indústria — como
  // num esquema de circuito. Sem rótulo: a posição já diz o que precisa.
  function desenharReferencia(g) {
    var esc = g.esc, y = g.refer.y, x = g.refer.x - 26 * esc;

    // Haste saindo da via para fora do anel, e as três barras do símbolo.
    ctx.strokeStyle = '#8f9cad';
    ctx.lineWidth = 1.4 * esc;
    ctx.beginPath();
    ctx.moveTo(g.refer.x, y);
    ctx.lineTo(x, y);
    ctx.stroke();

    ctx.lineWidth = 2.2 * esc;
    [[14, 0], [9, 5], [4, 10]].forEach(function (l) {
      ctx.beginPath();
      ctx.moveTo(x - l[1] * esc, y - l[0] * esc);
      ctx.lineTo(x - l[1] * esc, y + l[0] * esc);
      ctx.stroke();
    });
  }

  function desenharCaminhao(x, y, ang, caixas, esc) {
    var nCaixas = Math.max(0, Math.min(V_LIM, Math.round(caixas)));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(esc, esc);

    ctx.fillStyle = 'rgba(20,35,60,.16)';
    rrect(-19, -8, 40, 19, 4); ctx.fill();

    rrect(-20, -9, 27, 18, 3);
    ctx.fillStyle = '#f7f9fc'; ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = '#8f9cad'; ctx.stroke();

    rrect(8, -8, 13, 16, 3);
    ctx.fillStyle = '#2b6cb0'; ctx.fill();
    ctx.fillStyle = '#cfe3ff';
    ctx.fillRect(16, -5.5, 4, 11);

    var ix = -18, iy = -7, iw = 23, ih = 14;
    var cw = iw / CAIXAS_COLS, ch = ih / CAIXAS_ROWS;
    for (var n = 0; n < nCaixas; n++) {
      var col = n % CAIXAS_COLS;
      var row = Math.floor(n / CAIXAS_COLS);
      var bx = ix + col * cw;
      var by = iy + ih - (row + 1) * ch;
      ctx.fillStyle = '#f5a524';
      ctx.fillRect(bx + 0.35, by + 0.35, cw - 0.7, ch - 0.7);
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      ctx.fillRect(bx + 0.35, by + 0.35, cw - 0.7, 0.9);
    }

    ctx.restore();
  }

  function desenharRotulos(g) {
    var esc = g.esc, xm = (g.x0 + g.x1) / 2;
    texto('estrada de retorno — os mesmos caminhões, agora sem caixas', xm, g.yTop - 26 * esc,
      { tam: 12 * esc, cor: '#7a879a', peso: 600 });
    texto('via de entregas — cada caminhão passa pelas duas lojas, sem parar',
      xm, g.yBot + (g.empilhar ? 150 : 96) * esc, { tam: 12 * esc, cor: '#7a879a', peso: 600 });
  }

  // =============================================================
  // 4. SIMULAÇÃO
  // =============================================================

  var circ = resolver(state);
  var geo = null;
  var particulas = [];

  // A frota inteira é descrita por UM número: o quanto ela já andou. Os
  // caminhões ocupam posições igualmente espaçadas e todos têm a mesma
  // velocidade — densidade constante, como a de portadores num condutor.
  var dist = 0;
  var nCam = 0;
  var passoCam = 1;
  var marcas = [];   // pontos que disparam evento quando um caminhão cruza

  function configurarFrota() {
    nCam = Math.max(6, Math.round(geo.rota.total / (ESPACO_BASE * geo.esc)));
    passoCam = geo.rota.total / nCam;
    marcas = [{ s: geo.rota.sBateria, tipo: 'carga', k: 0 }];
    geo.lojas.forEach(function (loja) {
      marcas.push({ s: loja.s, tipo: 'entrega', loja: loja, k: 0 });
    });
    marcas.forEach(function (m) { m.k = Math.floor((dist - m.s) / passoCam); });
  }

  function emitirCaixas(loja, x, y) {
    var esc = geo.esc;
    var qtd = Math.max(1, Math.min(10, loja.caixas));
    for (var i = 0; i < qtd; i++) {
      particulas.push({
        x0: x, y0: y,
        x1: loja.x + (Math.random() - 0.5) * 46 * esc,
        y1: loja.y - (34 + Math.random() * 18) * esc,
        t: -i * 0.045, dur: 0.42 + Math.random() * 0.16
      });
    }
    loja.pulso = 1;
  }

  // Carregamento: as caixas saem da indústria e entram no caminhão que passa.
  function emitirCarga(x, y) {
    var b = geo.bateria, esc = geo.esc;
    var qtd = Math.max(1, Math.min(10, circ.V));
    for (var i = 0; i < qtd; i++) {
      particulas.push({
        x0: b.bx, y0: b.y + (Math.random() - 0.5) * 20 * esc,
        x1: x + (Math.random() - 0.5) * 14 * esc,
        y1: y + (Math.random() - 0.5) * 14 * esc,
        t: -i * 0.04, dur: 0.34 + Math.random() * 0.14
      });
    }
  }

  function passo(dt) {
    var i;
    dist += VEL_BASE * geo.esc * state.tempo * dt;

    geo.lojas.forEach(function (loja) {
      loja.pulso = Math.max(0, (loja.pulso || 0) - dt * 3);
    });

    // Um caminhão cruza cada marca a cada 'passoCam' de deslocamento.
    marcas.forEach(function (m) {
      var k = Math.floor((dist - m.s) / passoCam);
      if (k > m.k) {
        m.k = k;
        var p = pontoEm(geo.rota, m.s);
        if (m.tipo === 'carga') {
          if (circ.V > 0) emitirCarga(p.x, p.y);
        } else if (m.loja.caixas > 0) {
          emitirCaixas(m.loja, p.x, p.y);
        }
      }
    });

    for (i = 0; i < particulas.length; i++) particulas[i].t += dt;
    particulas = particulas.filter(function (p) { return p.t < p.dur; });
  }

  function desenhar() {
    var esc = geo.esc, i;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#f7f9fc';
    ctx.fillRect(0, 0, W, H);

    desenharVia(geo);
    desenharRotulos(geo);
    desenharReferencia(geo);
    desenharMedidores(geo, circ);
    desenharFabrica(geo, circ);
    geo.lojas.forEach(function (loja) { desenharLoja(loja, circ); });

    for (i = 0; i < nCam; i++) {
      var s = (i * passoCam + dist) % geo.rota.total;
      var p = pontoEm(geo.rota, s);
      desenharCaminhao(p.x, p.y, p.ang, cargaEm(geo.rota, s), esc);
    }

    // Depois da frota: são rótulos, e rótulo coberto por caminhão não informa.
    desenharTrechos(geo);

    particulas.forEach(function (p) {
      if (p.t < 0) return;
      var u = Math.min(1, p.t / p.dur);
      var x = p.x0 + (p.x1 - p.x0) * u;
      var y = p.y0 + (p.y1 - p.y0) * u - Math.sin(Math.PI * u) * 26 * esc;
      var lado = 6 * esc;
      ctx.globalAlpha = 1 - u * u;
      ctx.fillStyle = '#f5a524';
      ctx.fillRect(x - lado / 2, y - lado / 2, lado, lado);
      ctx.globalAlpha = 1;
    });
  }

  var ultimo = performance.now();
  function quadro(agora) {
    var dt = Math.min(0.05, (agora - ultimo) / 1000);
    ultimo = agora;
    if (geo) {
      if (!state.pausado) passo(dt);
      desenhar();
    }
    requestAnimationFrame(quadro);
  }

  // =============================================================
  // 5. FORMATAÇÃO
  // =============================================================

  function fmt(x, d) {
    return x.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function fmtNum(x) { return x.toLocaleString('pt-BR'); }
  function cxs(n) { return fmtNum(n) + (n === 1 ? ' caixa' : ' caixas'); }

  // =============================================================
  // 6. INTERFACE
  // =============================================================

  var el = {
    tensao: document.getElementById('tensao'),
    tensaoValor: document.getElementById('tensaoValor'),
    dicaTensao: document.getElementById('dicaTensao'),
    proporcao: document.getElementById('proporcao'),
    propA: document.getElementById('propA'),
    propB: document.getElementById('propB'),
    gerais: document.getElementById('leiturasGerais'),
    lojas: document.getElementById('leiturasLojas'),
    selo: document.getElementById('seloLei'),
    tempo: document.getElementById('tempo'),
    tempoValor: document.getElementById('tempoValor'),
    unidades: document.getElementById('unidades'),
    pausar: document.getElementById('btnPausar'),
    reiniciar: document.getElementById('btnReiniciar'),
    escala: document.getElementById('notaEscala')
  };

  function cartao(nome, valor, extra) {
    return '<div class="cartao"><span class="nome">' + nome + '</span>' +
      '<span class="valor">' + valor + '</span>' +
      (extra ? '<span class="caixas">' + extra + '</span>' : '') + '</div>';
  }

  function atualizarPainel() {
    var V = circ.V;

    el.tensaoValor.textContent = cxs(V) + (state.unidades ? ' · ' + fmtNum(V) + ' V' : '');
    el.dicaTensao.textContent = 'Cada caminhão chega vazio e recebe ' + cxs(V) + '.';

    el.propA.textContent = fmtNum(state.propA) + '%';
    el.propB.textContent = fmtNum(100 - state.propA) + '%';
    el.tempoValor.textContent = fmt(state.tempo, 2) + '×';

    el.gerais.innerHTML =
      cartao('Sai da indústria', fmtNum(V), 'caixas/caminhão') +
      cartao('Entregue', fmtNum(V), 'nas duas lojas') +
      cartao('Volta com', '0', 'caminhão vazio');

    var linhas = '';
    circ.lojas.forEach(function (l, i) {
      linhas +=
        '<div class="linhaLoja">' +
          '<span class="ponto" style="background:' + CORES[i] + '"></span>' +
          '<span class="nomeLoja">' + l.nome + '</span>' +
          '<span class="dados">' + fmtNum(l.pct) + '% · <b>' + cxs(l.caixas) + '</b>' +
            (state.unidades ? ' (' + fmtNum(l.caixas) + ' V)' : '') + '</span>' +
        '</div>';
    });
    el.lojas.innerHTML = linhas;

    el.selo.textContent = fmtNum(circ.lojas[0].caixas) + ' + ' + fmtNum(circ.lojas[1].caixas) +
      ' = ' + fmtNum(V) + ' — tudo o que saiu da indústria foi entregue no caminho.';

    el.escala.textContent = 'Espaçamento e velocidade dos caminhões são fixos: o mesmo fluxo ' +
      'em todos os pontos da via. A escala de tempo é apenas exibição.';
  }

  function reconstruirGeo() {
    var antiga = geo;
    var nova = construirGeometria(W, H, circ);

    if (antiga) dist *= nova.rota.total / antiga.rota.total;

    geo = nova;
    atualizarRampas(geo, circ);
    configurarFrota();
  }

  function aplicar() {
    circ = resolver(state);
    if (geo) atualizarRampas(geo, circ);
    atualizarPainel();
  }

  function redimensionar() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    reconstruirGeo();
  }

  // ---------- Eventos ----------

  el.tensao.addEventListener('input', function (e) {
    state.V = parseFloat(e.target.value);
    aplicar();
  });

  el.proporcao.addEventListener('input', function (e) {
    state.propA = parseFloat(e.target.value);
    aplicar();
  });

  el.tempo.addEventListener('input', function (e) {
    state.tempo = parseFloat(e.target.value);
    atualizarPainel();
  });

  el.unidades.addEventListener('change', function (e) {
    state.unidades = e.target.checked;
    atualizarPainel();
  });

  el.pausar.addEventListener('click', function () {
    state.pausado = !state.pausado;
    el.pausar.textContent = state.pausado ? 'Retomar' : 'Pausar';
  });

  el.reiniciar.addEventListener('click', function () {
    dist = 0;
    particulas = [];
    configurarFrota();
  });

  // ---------- Abas ----------

  var abas = document.querySelectorAll('.aba');
  abas.forEach(function (b) {
    b.addEventListener('click', function () {
      abas.forEach(function (o) {
        var on = o === b;
        o.classList.toggle('ativa', on);
        o.setAttribute('aria-selected', on ? 'true' : 'false');
        document.getElementById(o.dataset.alvo).classList.toggle('oculto', !on);
      });
      // o canvas fica sem medidas enquanto escondido: remede ao voltar
      if (b.dataset.alvo === 'painelSim') redimensionar();
    });
  });

  window.addEventListener('resize', redimensionar);
  if (window.ResizeObserver) new ResizeObserver(redimensionar).observe(canvas);

  // ---------- Início ----------
  redimensionar();
  aplicar();
  requestAnimationFrame(quadro);
})();
