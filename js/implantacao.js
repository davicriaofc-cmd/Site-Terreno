/* ---------------- IMPLANTAÇÃO — FONTE ÚNICA ----------------
   O polígono do lote e a posição de cada volume vivem aqui, e não dentro de
   cada cena: o maquete.html (Modelo 1 e painel da maquete no hero) lê estes
   números. Se a implantação mudar, muda num sítio só.

   Unidades: metros. Eixos: +x para nascente, -z para norte, y para cima.

   O LOTE é o polígono REAL, extraído da fotografia aérea do Google Earth que
   o utilizador mediu (16/10/2025), à escala de 0,60361 m por pixel — a que
   dá ao polígono os 17.500 m² do projeto e coincide com a barra de escala da
   própria interface (0,606). A origem é o centro do polígono.

   ROTAÇÕES — convenção do three.js, a única usada aqui: um volume com
   rotação r (graus) tem o eixo local x em (cos r, −sin r) e o eixo local z
   em (sin r, cos r), no plano (x, z) do mundo. Até dezembro de 2026 metade
   do código lia as rotações ao espelho (atan2 sem trocar o sinal): o
   desenho e as verificações de recuo não coincidiam, os apartamentos e o
   hotel saíam do lote e as moradias formavam uma barra corrida. Qualquer
   função que teste se um ponto está dentro de um volume tem de usar esta
   convenção — ver dentroPegada() no maquete.html e viaDeAcesso() abaixo.

   A implantação de dezembro de 2026 segue as marcações do utilizador sobre
   a maquete (o hotel desce para a cauda, os apartamentos vão para o lado
   poente do lobo norte, as moradias passam a ter a frente virada ao
   interior, a zona da piscina roda 180°, o estacionamento ocupa a faixa
   junto ao limite sudeste da cauda). Foi verificada por guião: nenhum canto
   de nenhum volume sai do lote — recuo mínimo 5,2 m nas moradias, 6 m nos
   apartamentos (4,85 m às varandas), 7 m no hotel (5,8 m às varandas) — e
   nenhum volume toca noutro. Os pilares das palas pequenas ficam a mais de
   2 m de qualquer caminho; a pala do hotel não tem pilares. Mexer num
   volume obriga a revalidar os outros. */
(function(){
  /* Limite real do lote — 21 vértices, 17.500 m². */
  var LOTE = [
                [12.2,-134.3],[30.8,-128.6],[33.1,-121.2],[118.3,-40.8],
                [47.8,18.4],[17.2,57.0],[16.1,65.8],[3.2,75.7],
                [-7.0,94.8],[-16.3,97.3],[-18.0,108.9],[-29.7,105.2],
                [-31.4,97.1],[-44.5,87.0],[-44.5,65.9],[-39.4,62.4],
                [1.4,-58.8],[-5.5,-83.8],[-30.2,-114.8],[-8.9,-123.2],
                [-4.7,-130.3]];

  /* 10 moradias ao longo do limite nordeste (113 m a direito). Cada uma tem
     8 m de frente ao longo da fila e 12 m de fundo; espaçadas 11,62 m, ficam
     3,6 m entre vizinhas. As costas ficam a 5,5 m do limite, viradas à
     estrada; a frente — envidraçada, com terraço e jardim — vira-se ao
     interior do lote, para o caminho e a piscina, como no render. */
  var CASAS = [
                [24.36,-113.64],[32.81,-105.66],[41.26,-97.69],[49.71,-89.71],[58.16,-81.74],
                [66.61,-73.76],[75.06,-65.79],[83.51,-57.81],[91.97,-49.84],[100.42,-41.86]];

  window.IMPLANTACAO = {
    AREA_M2: 17500,
    PERIMETRO_M: 660,
    LOTE: LOTE,
    CASAS: CASAS,
    CASA_ROT: -43.34,         /* graus: eixo local x ao longo da fila, +z para o interior */
    CASA_W: 8.0,              /* frente, ao longo da fila */
    CASA_D: 12.0,             /* fundo, do limite para o interior */
    CASA_PISOS: 2,
    CASA_H_PISO: 3.4,
    H_PISO: 4.0,              /* pé-direito dos edifícios de 3 pisos */

    /* Centro (x,z), dimensões em planta, rotação em graus (convenção acima).
       HOTEL_A — o edifício principal, ao longo do limite poente (rot 71,4:
         o eixo maior segue o limite), com o topo sul onde apontava a seta
         amarela. Recuo de 7 m ao limite.
       HOTEL_B — o segundo bloco do hotel, que ficou onde estava.
       APART — paralelo ao limite poente do lobo norte, recuo de 6 m.
       DECK, PISCINA e BAR — a mesma composição de antes, rodada 180°: o bar
         passou para o lado das moradias.
       RELVADO — a sudeste do deck, entre a piscina e o limite. */
    HOTEL_A:{x:-14.63, z:38.03, w:56, d:16, pisos:3, rot:71.40},
    HOTEL_B:{x:22.8, z:1.2, w:16, d:22, pisos:3, rot:-71.4},
    APART:{x:5.17, z:-92.48, w:52, d:14, pisos:3, rot:-51.45},
    DECK:{x:38.4, z:-41.5, w:34, d:24, rot:223.4},
    PISCINA:{x:38.4, z:-41.5, w:20, d:10, rot:223.4},   /* 200 m² */
    BAR:{x:51.89, z:-55.77, w:9, d:7, rot:223.4},
    RELVADO:{x:56.4, z:-20.1, w:28, d:20, rot:43.34},

    /* Estacionamento à superfície, na faixa junto ao limite sudeste da
       cauda (o resto do estacionamento é em cave). Um corredor de 6 m com
       lugares de 2,5 × 5 m dos dois lados, a 90°. O eixo passa em `o` com a
       direção `ang` (graus, no plano x–z); `de` e `ate` são as distâncias ao
       longo do eixo onde o corredor começa e acaba. Cada lugar é [s, lado]:
       s ao longo do eixo, lado +1 do lado do hotel, −1 do lado do limite.
       Os lugares que ficavam a menos de 1,5 m do limite ou a menos de 3 m da
       pegada do hotel foram retirados no guião. `ilhas` são canteiros com
       árvore, no lugar de um lugar a cada sete. */
    PARQUE:{
      o:[21.0,30.0], ang:123.0, de:12.0, ate:70.0, corredor:6.0, lugar:[2.5,5.0],
      lugares:[[31.75,1],[34.25,1],[36.75,1],[39.25,1],[41.75,1],[56.75,1],[59.25,1],[61.75,1],[64.25,1],[66.75,1],[19.75,-1],[22.25,-1],[24.75,-1],[27.25,-1],[29.75,-1],[32.25,-1],[37.25,-1],[39.75,-1],[42.25,-1],[44.75,-1],[47.25,-1],[49.75,-1],[54.75,-1],[57.25,-1],[59.75,-1],[62.25,-1],[64.75,-1],[67.25,-1]],
      ilhas:[[44.25,1],[34.75,-1],[52.25,-1]],
      /* entrada a norte e saída a sul, até à via que contorna o lote */
      entrada:[[14.46,40.06],[20.34,43.88],[25.37,47.14],[31.42,51.94]],
      saida:[[-17.12,88.71],[-18.76,91.22],[-12.60,95.60],[-9.15,103.66]],
      /* deixar e apanhar à porta do hotel, debaixo da pala */
      largada:[[14.19,40.48],[13.34,40.33],[12.15,40.11],[10.74,39.86],[9.26,39.61],[7.83,39.40],[6.59,39.26],[5.49,39.18],[4.42,39.12],[3.41,39.10],[2.48,39.13],[1.64,39.25],[0.92,39.47],[0.35,39.81],[-0.09,40.27],[-0.43,40.81],[-0.70,41.39],[-0.94,41.99],[-1.17,42.56],[-1.40,43.13],[-1.61,43.71],[-1.77,44.31],[-1.89,44.91],[-1.95,45.51],[-1.94,46.10],[-1.88,46.65],[-1.77,47.15],[-1.61,47.65],[-1.36,48.19],[-1.02,48.80],[-0.56,49.52],[0.12,50.45],[1.01,51.57],[2.00,52.76],[2.97,53.91],[3.81,54.89],[4.39,55.58]],
      praca:[[-3.54,30.16],[13.55,35.91],[1.27,54.99],[-10.56,51.01]]
    },
    PALA:{x:-3.73, z:41.70},

    /* Caminhos pedonais: ligam a piscina às moradias, ao hotel, aos
       apartamentos e ao relvado. Pontos [x,z]. */
    CAMINHOS:{
      moradias: [[12.20,-107.79],[93.65,-30.92]],
      bar: [[55.15,-58.86],[59.34,-63.30]],
      hotel: [[25.68,-29.48],[12.00,-14.00],[2.00,0.00],[-5.22,10.07]],
      hotelB: [[2.00,0.00],[6.12,6.81],[11.62,4.96]],
      apart: [[29.88,-50.51],[24.50,-62.50],[22.12,-71.20]],
      apartNE: [[17.34,-89.39],[24.18,-94.83]],
      relvado: [[46.92,-32.49],[49.12,-27.81]],
      relvadoNE: [[67.02,-30.12],[80.00,-33.00],[85.65,-38.47]],
      parqueSul: [[-19.96,66.41],[-15.68,72.49],[-4.05,68.58]]
    },

    /* Portão: onde a entrada do estacionamento cruza o limite sudeste, que é
       por onde a estrada pública passa encostada ao lote. */
    ACESSO: {x:25.37, z:47.14},
    ACESSO_SAIDA: {x:-12.32, z:96.24},

    afastar: afastar,
    viaDeAcesso: viaDeAcesso
  };

  /* Afasta um polígono d metros para fora, por bissetriz. Serve para a via
     perimetral e para desenhar recuos a partir do limite. */
  function afastar(pol, d){
    var horario = areaCom(pol) < 0, n = pol.length, out = [];
    for(var i=0;i<n;i++){
      var a = pol[(i-1+n)%n], b = pol[i], c = pol[(i+1)%n];
      var n1 = normal(a,b,horario), n2 = normal(b,c,horario);
      var bx = n1[0]+n2[0], bz = n1[1]+n2[1], L = Math.hypot(bx,bz) || 1;
      bx/=L; bz/=L;
      var t = Math.min(d/Math.max(bx*n1[0]+bz*n1[1], 0.3), d*3);
      out.push([b[0]+bx*t, b[1]+bz*t]);
    }
    return out;
  }
  function areaCom(pol){
    var a=0;
    for(var i=0,n=pol.length;i<n;i++){ var p=pol[i], q=pol[(i+1)%n]; a += p[0]*q[1]-q[0]*p[1]; }
    return a/2;
  }
  function normal(a,b,horario){
    var dx=b[0]-a[0], dz=b[1]-a[1], L=Math.hypot(dx,dz)||1;
    return horario ? [-dz/L, dx/L] : [dz/L, -dx/L];
  }

  /* Via de acesso: um anel a `dist` do limite que se desvia para dentro
     onde encontra construção, em vez de lhe passar por baixo. `pegadas` é
     uma lista de {x,z,w,d,r} em radianos. */
  function viaDeAcesso(pol, pegadas, dist, margem){
    var base = afastar(pol, dist), pts = [], i, k;
    for(i=0;i<base.length;i++){
      var a = base[i], b = base[(i+1)%base.length];
      var L = Math.hypot(b[0]-a[0], b[1]-a[1]), n = Math.max(1, Math.round(L/6));
      for(k=0;k<n;k++) pts.push([a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n]);
    }
    var cx=0, cz=0;
    for(i=0;i<pol.length;i++){ cx+=pol[i][0]; cz+=pol[i][1]; }
    cx/=pol.length; cz/=pol.length;
    pts = pts.map(function(p){
      var x=p[0], z=p[1];
      for(var t=0;t<70;t++){
        var bate = pegadas.some(function(f){
          /* convenção three.js: local x = (cos r, −sin r), local z = (sin r, cos r) */
          var dx=x-f.x, dz=z-f.z, c=Math.cos(f.r), s=Math.sin(f.r);
          var lx=dx*c-dz*s, lz=dx*s+dz*c;
          return Math.abs(lx) < f.w/2+margem && Math.abs(lz) < f.d/2+margem;
        });
        if(!bate) break;
        var vx=cx-x, vz=cz-z, L=Math.hypot(vx,vz)||1;
        x += vx/L*1.4; z += vz/L*1.4;
      }
      return [x,z];
    });
    for(var s=0;s<4;s++){
      pts = pts.map(function(p,i){
        var a=pts[(i-1+pts.length)%pts.length], b=pts[(i+1)%pts.length];
        return [(a[0]+p[0]*2+b[0])/4, (a[1]+p[1]*2+b[1])/4];
      });
    }
    pts.push(pts[0].slice());
    return pts;
  }
})();
