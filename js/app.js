(function () {
  'use strict';

  var datos = window.AGEB_DATA;
  var meta = datos.meta;
  // ColorBrewer YlOrBr, 5 clases: secuencial y apta para daltonismo
  var COLORES = ['#ffffd4', '#fed98e', '#fe9929', '#d95f0e', '#993404'];

  var COMPONENTES = [
    { id: 'exp', nombre: 'Exposición', indicadores: [
      ['Temperatura superficial máx.', ' °C'],
      ['Lluvia en 5 días (percentil 95)', ' mm'],
      ['Profundidad media de inundación', ' m'],
      ['Área inundable', ' %']
    ] },
    { id: 'sen', nombre: 'Sensibilidad', indicadores: [
      ['Densidad de población', ' hab/km²'],
      ['Población de 0 a 5 años', ' %'],
      ['Población de 65 años y más', ' %'],
      ['Población con discapacidad', ' %']
    ] },
    { id: 'cap', nombre: 'Déficit de capacidad adaptativa', indicadores: [
      ['Inclusión social urbana (IISU)', ''],
      ['Escolaridad promedio', ' años'],
      ['Desocupación', ' %'],
      ['Cobertura vegetal', ' %']
    ] }
  ];

  function fmt(n, decimales) {
    return n.toLocaleString('es-MX', {
      minimumFractionDigits: decimales, maximumFractionDigits: decimales
    });
  }

  // --- Mapa ---
  var mapa = L.map('mapa', { zoomSnap: 0.25 });
  // OpenStreetMap no sirve teselas a páginas abiertas como archivo (file://):
  // en ese caso se muestran solo las AGEB.
  if (location.protocol !== 'file:') {
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      className: 'fondo',
      maxZoom: 19
    }).addTo(mapa);
  }

  // La vista inicial debe existir antes de crear el lienzo SVG
  mapa.fitBounds(L.geoJSON(datos).getBounds(), { padding: [10, 10] });
  var renderer = L.svg({ padding: 0.5 }).addTo(mapa);

  // Trama diagonal para las AGEB sin dato
  renderer._container.insertAdjacentHTML('afterbegin',
    '<defs><pattern id="trama" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
    '<rect width="6" height="6" fill="#e4e4e4"/><line x1="0" y1="0" x2="0" y2="6" stroke="#777" stroke-width="2"/>' +
    '</pattern></defs>');

  function estilo(f) {
    var clase = f.properties.clase;
    return {
      fillColor: clase === null ? 'url(#trama)' : COLORES[clase],
      fillOpacity: 0.85,
      color: '#5c5c5c',
      weight: 0.6
    };
  }

  var seleccion = null;
  var capa = L.geoJSON(datos, {
    renderer: renderer,
    style: estilo,
    onEachFeature: function (f, l) {
      var p = f.properties;
      l.bindTooltip('AGEB ' + p.ageb + ': ' + (p.ivc === null ? 'sin dato' : fmt(p.ivc, 2)), { sticky: true });
      l.on('click', function () { seleccionar(l); });
    }
  }).addTo(mapa);

  // --- Leyenda ---
  var filas = meta.clases.map(function (c, i) {
    return '<li><span class="muestra" style="background:' + COLORES[i] + '"></span>' +
      '<span>' + c.nombre + '</span><span>' + fmt(c.min, 2) + '–' + fmt(c.max, 2) + '</span></li>';
  }).reverse();
  filas.push('<li><span class="muestra sin-dato"></span><span>Sin dato</span><span>' + meta.sinDato + ' AGEB</span></li>');
  document.getElementById('leyenda-lista').innerHTML = filas.join('');

  // --- Cifras de la metodología ---
  document.querySelectorAll('[data-meta]').forEach(function (el) {
    var clave = el.getAttribute('data-meta');
    el.textContent = (clave === 'min' || clave === 'max') ? fmt(meta[clave], 2) : meta[clave];
  });

  // --- Ficha ---
  var ficha = document.getElementById('ficha');
  var contenido = document.getElementById('ficha-contenido');

  function barra(valor) {
    return '<div class="barra"><i style="width:' + (valor === null ? 0 : valor * 100) + '%"></i></div>';
  }

  function filaIndicador(def, par) {
    var valor = par[0];
    var norm = par[1];
    var texto = valor === null ? 'Sin dato'
      : typeof valor === 'string' ? valor
      : valor.toLocaleString('es-MX', { maximumFractionDigits: 2 }) + def[1];
    return '<tr><td>' + def[0] + '</td><td>' + texto + '</td><td>' +
      (norm === null ? '—' : fmt(norm, 2)) + '</td></tr>';
  }

  function html(p) {
    var h = '<h2>AGEB ' + p.ageb + '</h2>' +
      '<p class="clave">CVEGEO ' + p.cvegeo + ' · ' + p.pob.toLocaleString('es-MX') + (p.pob === 1 ? ' habitante' : ' habitantes') + '</p>';

    if (p.ivc === null) {
      h += '<p class="aviso"><strong>Sin índice.</strong> Algún componente tiene menos de tres de sus cuatro indicadores.</p>';
    } else {
      h += '<p class="indice"><strong>' + fmt(p.ivc, 3) + '</strong>' +
        '<span class="etiqueta" style="background:' + COLORES[p.clase] + ';color:' + (p.clase > 2 ? '#fff' : '#000') + '">' +
        meta.clases[p.clase].nombre + '</span></p>' +
        barra(p.ivc) + '<div class="ejes"><span>0</span><span>IVC</span><span>1</span></div>';
      if (p.n < 12) {
        h += '<p class="aviso">Calculado con ' + p.n + ' de 12 indicadores.</p>';
      }
    }

    COMPONENTES.forEach(function (c) {
      var sub = p.sub[c.id];
      h += '<h3><span>' + c.nombre + '</span><span>' + (sub === null ? 'Sin dato' : fmt(sub, 3)) + '</span></h3>' +
        barra(sub) +
        '<table><thead><tr><th>Indicador</th><th>Valor</th><th>0–1</th></tr></thead><tbody>' +
        c.indicadores.map(function (def, i) { return filaIndicador(def, p.ind[c.id][i]); }).join('') +
        '</tbody></table>';
    });

    return h + '<p class="clave">En la columna 0–1, un valor más alto indica mayor vulnerabilidad. «—» significa que no entra en el cálculo.</p>';
  }

  function seleccionar(l) {
    if (seleccion) capa.resetStyle(seleccion);
    seleccion = l;
    l.setStyle({ weight: 3.5, color: '#000' });
    l.bringToFront();
    l.closeTooltip();

    contenido.innerHTML = html(l.feature.properties);
    ficha.hidden = false;
    ficha.scrollTop = 0;

    // Mueve el mapa solo si la ficha taparía el AGEB elegido
    var caja = document.getElementById('mapa').getBoundingClientRect();
    var panel = ficha.getBoundingClientRect();
    var movil = window.matchMedia('(max-width: 720px)').matches;
    mapa.panInside(l.getBounds().getCenter(), {
      paddingTopLeft: [40, 40],
      paddingBottomRight: movil
        ? [40, Math.max(40, caja.bottom - panel.top + 30)]
        : [panel.width + 50, 40]
    });
  }

  function cerrar() {
    ficha.hidden = true;
    if (seleccion) capa.resetStyle(seleccion);
    seleccion = null;
  }

  document.getElementById('cerrar').addEventListener('click', cerrar);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrar(); });
  document.querySelector('header nav a').addEventListener('click', cerrar);
})();
