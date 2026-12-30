/** The map page's own code. Constant on purpose: see the note inside, and `mapHtml.ts`. */
export const MAP_JS = `
(function(){
  // Everything that varies comes from this data block, so the script itself never changes and the
  // site's Content Security Policy can allow it by its hash (scripts/web-headers.mjs).
  var CFG = JSON.parse(document.getElementById('cfg').textContent);
  var sg = L.latLngBounds([1.144, 103.585], [1.494, 104.1]);
  var map = L.map('map', {zoomControl:true, attributionControl:true, maxBounds:sg,
    maxBoundsViscosity:1, minZoom:11, maxZoom:19}).setView(CFG.center, 13);
  map.zoomControl.setPosition('topright');

  // Basemap: planning areas, in a pane under the tiles.
  map.createPane('base'); map.getPane('base').style.zIndex = 150;
  map.createPane('names'); map.getPane('names').style.zIndex = 160;
  map.getPane('names').style.pointerEvents = 'none';
  var AREAS = CFG.areas;
  AREAS.forEach(function(a){
    var rings = a[1].map(function(r){ return r.split(' ').map(function(pt){
      var c = pt.split(','); return [+c[1], +c[0]]; }); });
    L.polygon(rings, {pane:'base', color:CFG.edge, weight:1, fillColor:CFG.land, fillOpacity:1,
      interactive:false}).addTo(map);
    var b = L.polygon(rings[0]).getBounds().getCenter();
    L.marker(b, {pane:'names', interactive:false, keyboard:false,
      icon: L.divIcon({className:'', iconSize:[0,0], html:'<div class="area">'+a[0]+'</div>'})}).addTo(map);
  });
  function zoomClass(){ document.body.classList.toggle('z12', map.getZoom() >= 12); }
  map.on('zoomend', zoomClass); zoomClass();
  map.attributionControl.addAttribution(CFG.attribution);

  if (CFG.tiles) L.tileLayer('https://www.onemap.gov.sg/maps/tiles/' + CFG.style + '/{z}/{x}/{y}.png', {
    detectRetina:true, maxZoom:19, minZoom:11,
    attribution:'<img src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png" style="height:16px;width:16px;" alt=""/>&nbsp;<a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener noreferrer">OneMap</a>&nbsp;&copy;&nbsp;contributors&nbsp;&#124;&nbsp;<a href="https://www.sla.gov.sg/" target="_blank" rel="noopener noreferrer">Singapore Land Authority</a>'
  }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');

  var layer = L.layerGroup().addTo(map), me = null, markers = {};
  function send(m){
    var s = JSON.stringify(m);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent !== window) window.parent.postMessage({source:'kaki-map', data:s}, '*');
  }
  function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function icon(pin, sel){
    var listing = pin.kind === 'listing';
    var num = pin.number != null;
    var cls = 'pin' + (sel ? ' sel' : '') + (num ? '' : listing ? ' listing' : pin.stack || pin.count || pin.person || pin.liked ? '' : ' dot')
      + (pin.color && !pin.person ? ' own' : '') + (pin.person ? ' person' : '') + (pin.liked ? ' liked' : '') + (pin.small ? ' small' : '');
    var text = num ? pin.number : pin.stack ? pin.stack : pin.liked ? '\u2665' : listing || pin.person ? esc(pin.glyph || '') : (pin.count || '');
    var paint = !pin.color ? '' : pin.person ? ' style="color:'+pin.color+';border-color:'+pin.color+'"' : sel ? '' : ' style="background:'+pin.color+'"';
    var kind = pin.person ? ' person' : sel ? ' sel' : pin.tip ? ' tip' : '';
    var says = pin.tip ? '<b>'+esc(pin.tip)+'</b>' : '';
    var name = pin.tag && (sel || !pin.tip) ? esc(pin.tag) : '';
    return L.divIcon({className:'', iconSize:[28,28], iconAnchor:[14,14],
      html:'<div class="'+cls+'"'+paint+' role="button" aria-label="'+esc(pin.stack ? pin.stack+' places here, '+pin.label+' and more' : pin.label)+'">'+text+'</div>'
        + (says || name ? '<div class="tag'+kind+'" data-c="tag'+kind+'"'+(pin.person ? paint : '')+' aria-hidden="true">'+says+name+'</div>' : '')});
  }
  // Names go under their pin, above it or beside it, or are left out: never over another pin or name.
  function tidyTags(){
    var box = map.getContainer().getBoundingClientRect(), taken = [];
    var note = document.querySelector('.leaflet-control-attribution');
    if (note) taken.push(note.getBoundingClientRect());
    function hits(r){ return r.left < box.left + 2 || r.right > box.right - 2 || r.top < box.top + 2 ||
      r.bottom > box.bottom - 2 || taken.some(function(t){
        return r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top; }); }
    document.querySelectorAll('.pin').forEach(function(p){ taken.push(p.getBoundingClientRect()); });
    if (CFG.corner) taken.push({left:box.right-150, right:box.right, top:box.top, bottom:box.top+56});
    // What matters most gets its name first: the place looked at, then the middle.
    var RANK = {'tag sel':0, 'tag midname':1, 'tag person':2, 'tag tip':3};
    function rank(t){ var n = RANK[t.getAttribute('data-c')]; return n == null ? 9 : n; }
    Array.prototype.slice.call(document.querySelectorAll('.tag')).sort(function(a, b){ return rank(a) - rank(b); }).forEach(function(t){
      var own = t.getAttribute('data-c') || 'tag';
      var fits = ['', ' up', ' right', ' left'].some(function(c){
        t.className = own + c; return !hits(t.getBoundingClientRect()); });
      // The one they are looking at is always named.
      if (!fits && own === 'tag sel') { t.className = own; fits = true; }
      if (fits) taken.push(t.getBoundingClientRect()); else t.className = own + ' off';
    });
  }
  map.on('zoomend moveend resize', tidyTags);
  function view(){
    var b = map.getBounds();
    send({type:'view', zoom: map.getZoom(), box: {south:b.getSouth(), west:b.getWest(), north:b.getNorth(), east:b.getEast()}});
  }
  map.on('moveend resize', view);

  // Meeting in the middle: everyone's reach grows at one speed until all of it touches, then the
  // ways there are drawn. A path that comes early waits its turn.
  map.createPane('reach'); map.getPane('reach').style.zIndex = 350;
  var reach = L.layerGroup().addTo(map), ways = L.layerGroup().addTo(map), run = 0, growing = false, next = null;
  function during(ms, step, end){
    var mine = ++run, t0 = performance.now();
    (function tick(){
      if (mine !== run) return;
      var k = Math.min(1, (performance.now() - t0) / ms);
      step(k);
      if (k < 1) requestAnimationFrame(tick); else if (end) end();
    })();
  }
  function middle(m){
    L.marker([m.at.lat, m.at.lng], {interactive:false, keyboard:false, zIndexOffset:900,
      icon: L.divIcon({className:'', iconSize:[28,28], iconAnchor:[14,14],
        html:'<div class="pin mid"></div><div class="tag midname" data-c="tag midname">'+esc(m.label)+'</div>'})}).addTo(reach);
    tidyTags();
  }
  var played = '', glide = false;
  function meet(m, still){
    run++; growing = false; reach.clearLayers();
    if (!m) return;
    var who = JSON.stringify(m.points);
    if (still || who === played) { middle(m); send({type:'met'}); return; }
    played = who;
    growing = true;
    var rings = m.points.map(function(p){ return L.circle([p.lat, p.lng], {pane:'reach', radius:1, color:p.color,
      weight:3, opacity:1, fillColor:p.color, fillOpacity:.22, interactive:false}).addTo(reach); });
    var lines = m.points.map(function(p){ return [[p.color,12,.35],[p.color,5,1],['#fff',2,.9]].map(function(s){
      return {p:p.path, o:s[2], l:L.polyline([], {color:s[0], weight:s[1], opacity:s[2], lineCap:'round', interactive:false}).addTo(reach)}; }); });
    lines = [].concat.apply([], lines);
    during(1900, function(k){
      rings.forEach(function(c){ c.setRadius(Math.max(1, m.km * 1000 * k)); });
      var e = 1 - Math.pow(1 - k, 2);
      lines.forEach(function(x){ x.l.setLatLngs(x.p.slice(0, Math.max(2, Math.ceil(x.p.length * e)))); });
    }, function(){
      middle(m);
      // A moment to see it, then it all goes and the ordinary map comes back.
      during(1200, function(t){ var k = Math.max(0, t * 2 - 1);
        rings.forEach(function(c){ c.setStyle({opacity:1 - k, fillOpacity:.22 * (1 - k)}); });
        lines.forEach(function(x){ x.l.setStyle({opacity:x.o * (1 - k)}); });
      }, function(){
        rings.forEach(function(c){ reach.removeLayer(c); });
        lines.forEach(function(x){ reach.removeLayer(x.l); });
        growing = false; glide = true; send({type:'met'});
        if (next) { var n = next; next = null; paths(n[0], n[1]); }
      });
    });
  }
  function paths(ps, still){
    if (growing) { next = [ps, still]; return; }
    ways.clearLayers();
    var lines = ps.map(function(p){
      var o = {interactive:false, lineCap:'round', lineJoin:'round'};
      function line(x){ var l = L.polyline([], Object.assign({}, o, x)).addTo(ways); return l; }
      return {p:p, on: p.guess ? [line({color:p.color, weight:4, dashArray:'2 9'})]
        : [line({color:p.color, weight:13, opacity:.35}), line({color:p.color, weight:6}), line({color:'#fff', weight:2, opacity:.9})]};
    });
    function to(k){ lines.forEach(function(l){
      var n = l.p.points.length, some = k >= 1 ? l.p.points : l.p.points.slice(0, Math.max(2, Math.ceil(n * k)));
      if (k < 1 && n === 2) { var a = l.p.points[0], b = l.p.points[1]; some = [a, [a[0] + (b[0]-a[0])*k, a[1] + (b[1]-a[1])*k]]; }
      l.on.forEach(function(x){ x.setLatLngs(some); }); }); }
    if (still) to(1); else during(900, to);
  }
  function handle(m){
    if (m.type === 'pins') {
      layer.clearLayers(); markers = {};
      m.pins.forEach(function(pin){
        var mk = L.marker([pin.lat, pin.lng], {icon: icon(pin, pin.id === m.selected),
          keyboard:true, title: pin.label, zIndexOffset: pin.id === m.selected ? 1000 : pin.person ? 800 : pin.tip ? 600 : pin.small ? -200 : 0});
        mk.on('click', function(){ send({type:'pin', id: pin.id}); });
        mk.addTo(layer); markers[pin.id] = mk;
      });
      // Routes: only paths the routing service sent. Never a straight line between two pins.
      (m.lines || []).forEach(function(l){
        L.polyline(l.points, {color:'#fff', weight:l.dotted ? 6 : 8, opacity:.9, interactive:false}).addTo(layer);
        L.polyline(l.points, l.dotted
          ? {color:l.color, weight:4, dashArray:'1 8', lineCap:'round'}
          : {color:l.color, weight:5}).bindTooltip(esc(l.label), {sticky:true}).addTo(layer);
      });
      tidyTags();
    } else if (m.type === 'fit') {
      if (m.points) {
        var q = m.pad || {top:24, right:24, bottom:24, left:24};
        if (m.points.length) map.fitBounds(L.latLngBounds(m.points.map(function(p){ return [p.lat, p.lng]; })),
          {paddingTopLeft:[q.left, q.top], paddingBottomRight:[q.right, q.bottom], maxZoom:15, animate:glide});
        glide = false;
        view();
        tidyTags();
        return;
      }
      var pts = Object.keys(markers).map(function(k){ return markers[k].getLatLng(); });
      layer.eachLayer(function(l){ if (l.getLatLngs) pts = pts.concat(l.getLatLngs()); });
      // The full-screen map leaves room for the controls drawn over it; a small embedded one
      // (a directory or detail map) cannot spare that much.
      var full = map.getSize().y > 500;
      if (pts.length) map.fitBounds(L.latLngBounds(pts), {paddingTopLeft: full ? [24,170] : [24,24],
        paddingBottomRight: full ? [24,300] : [24,24], maxZoom:15, animate:false});
      tidyTags();
    } else if (m.type === 'meet') { meet(m.meet, m.still);
    } else if (m.type === 'paths') { paths(m.paths, m.still);
    } else if (m.type === 'focus') {
      // Into the middle of what the card at the bottom leaves free, or it would cover its own pin.
      var z = m.zoom || Math.max(map.getZoom(), 15), f = m.pad || {top:0, bottom:0};
      map.flyTo(map.unproject(map.project([m.lat, m.lng], z).add([0, (f.bottom - f.top) / 2]), z), z, {duration:.6});
    } else if (m.type === 'drop') {
      dropping = !!m.on;
      map.getContainer().style.cursor = dropping ? 'crosshair' : '';
    } else if (m.type === 'me') {
      if (me) me.remove();
      me = L.marker([m.lat, m.lng], {icon: L.divIcon({className:'', html:'<div class="me"></div>', iconSize:[16,16], iconAnchor:[8,8]}), interactive:false}).addTo(map);
    }
  }
  // Dropping a pin: only when the app asked for it.
  var dropping = false;
  map.on('click', function(e){
    if (dropping) send({type:'drop', lat:e.latlng.lat, lng:e.latlng.lng});
    else send({type:'blank'});
  });
  window.__kaki = handle;
  window.addEventListener('message', function(e){
    if (e.data && e.data.source === 'kaki-host') handle(JSON.parse(e.data.data));
  });
  send({type:'ready'});
})();
`;
