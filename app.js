const firebaseConfig = {
  apiKey: "AIzaSyCkX_HQ_YZXTLUI7amRYaEhRHf0C2MsFkY",
  authDomain: "hacs-mantenimiento.firebaseapp.com",
  projectId: "hacs-mantenimiento",
  storageBucket: "hacs-mantenimiento.firebasestorage.app",
  messagingSenderId: "696609032150",
  appId: "1:696609032150:web:d69f1a74318bef38058677"
};

firebase.initializeApp(firebaseConfig);
const fs = firebase.firestore();
const st = firebase.storage();

let equipos=[], mantenimientos=[], programaciones=[], ots=[], areas=[];
let charts={};
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const today=()=>new Date().toISOString().slice(0,10);
const nowTime=()=>new Date().toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
function addDays(date,days){ if(!date) return ''; const d=new Date(date+'T00:00:00'); d.setDate(d.getDate()+Number(days||30)); return d.toISOString().slice(0,10); }
function daysTo(date){ if(!date) return 9999; const h=new Date(); h.setHours(0,0,0,0); const d=new Date(date+'T00:00:00'); return Math.ceil((d-h)/86400000); }
function estado(e){ const p=e.proximo||addDays(e.ultimo,e.frecuencia||30); const d=daysTo(p); if(d<0)return ['Vencido','venc']; if(d<=15)return ['Próximo','prox']; return ['Correcto','ok']; }
function show(id,btn){ document.querySelectorAll('.page').forEach(p=>p.classList.remove('active')); $(id).classList.add('active'); document.querySelectorAll('.nav').forEach(n=>n.classList.remove('active')); if(btn)btn.classList.add('active'); render(); }
setInterval(()=>{$('clock').innerHTML=new Date().toLocaleDateString('es-MX')+'<br>'+new Date().toLocaleTimeString('es-MX')},1000);
$('mttoFecha').value=today(); $('otFecha').value=today(); $('progFecha').value=today();
$('usuarioActual').value=localStorage.getItem('HACS_USER')||'';
function guardarUsuario(){ localStorage.setItem('HACS_USER',$('usuarioActual').value.trim()); }

function listen(){
 $('firebaseInfo').textContent='Proyecto conectado: '+firebaseConfig.projectId+' | Storage: '+firebaseConfig.storageBucket;
 fs.collection('equipos').onSnapshot(s=>{ equipos=s.docs.map(d=>({id:d.id,...d.data()})); syncAreasFromEquipos(); render(); $('syncStatus').textContent='Sincronizado'; },e=>err(e));
 fs.collection('mantenimientos').orderBy('fecha','desc').onSnapshot(s=>{ mantenimientos=s.docs.map(d=>({id:d.id,...d.data()})); render(); },e=>err(e));
 fs.collection('programaciones').orderBy('fecha','asc').onSnapshot(s=>{ programaciones=s.docs.map(d=>({id:d.id,...d.data()})); render(); },e=>err(e));
 fs.collection('ots').orderBy('fecha','desc').onSnapshot(s=>{ ots=s.docs.map(d=>({id:d.id,...d.data()})); render(); },e=>err(e));
 fs.collection('areas').orderBy('nombre').onSnapshot(s=>{ areas=s.docs.map(d=>d.data().nombre); renderAreas(); },e=>err(e));
}
function err(e){ console.error(e); $('syncStatus').textContent='Error Firebase: '+e.message; }
listen();

async function cargarSeed(){
 if(!confirm('Se cargarán/actualizarán los equipos del Excel en Firebase. ¿Continuar?')) return;
 const batchSize=400; let count=0;
 for(let i=0;i<window.SEED_EQUIPOS.length;i+=batchSize){
   const batch=fs.batch();
   window.SEED_EQUIPOS.slice(i,i+batchSize).forEach(e=>{ const id=String(e.codigo).replace(/[\/\.#\$\[\]]/g,'-'); batch.set(fs.collection('equipos').doc(id), {...e, actualizado:new Date().toISOString()}, {merge:true}); count++; });
   await batch.commit();
 }
 alert('Equipos sincronizados: '+count);
}
function syncAreasFromEquipos(){ [...new Set(equipos.map(e=>e.area).filter(Boolean))].forEach(a=>fs.collection('areas').doc(a.replace(/[\/\.#\$\[\]]/g,'-')).set({nombre:a},{merge:true})); }

function render(){ renderMetrics(); fillSelects(); renderEquipos(); renderProximos(); renderHistorial(); renderProgramaciones(); renderOT(); renderCharts(); renderAreas(); }
function renderMetrics(){ let venc=0,prox=0; equipos.forEach(e=>{const c=estado(e)[1]; if(c==='venc')venc++; if(c==='prox')prox++;}); $('mEquipos').textContent=equipos.length; $('mMtto').textContent=mantenimientos.length; $('mProx').textContent=prox; $('mVenc').textContent=venc; }
function fillSelects(){ const opts=['<option value="">Seleccione equipo</option>'].concat(equipos.sort((a,b)=>(a.codigo||'').localeCompare(b.codigo||'')).map(e=>`<option value="${esc(e.id||e.codigo)}">${esc(e.codigo)} - ${esc(e.nombre)}</option>`)).join(''); ['progEquipo','mttoEquipo','otEquipo'].forEach(id=>{ if($(id) && $(id).dataset.len!=String(equipos.length)){ $(id).innerHTML=opts; $(id).dataset.len=equipos.length; }}); const opts2=['<option value="">Todos los equipos</option>'].concat(equipos.map(e=>`<option value="${esc(e.id||e.codigo)}">${esc(e.codigo)} - ${esc(e.nombre)}</option>`)).join(''); ['histEquipo','repEquipo'].forEach(id=>{ if($(id) && $(id).dataset.len!=String(equipos.length)){ $(id).innerHTML=opts2; $(id).dataset.len=equipos.length; }}); }
function renderEquipos(){ const q=($('buscarEquipo')?.value||'').toLowerCase(); $('tablaEquipos').innerHTML=equipos.filter(e=>JSON.stringify(e).toLowerCase().includes(q)).map(e=>{const [t,c]=estado(e); return `<tr><td>${esc(e.codigo)}</td><td>${esc(e.nombre)}</td><td>${esc(e.area)}</td><td>${esc(e.ubicacion)}</td><td>${esc(e.proximo||addDays(e.ultimo,e.frecuencia))}</td><td><span class="badge ${c}">${t}</span></td><td><button onclick="verEquipo('${esc(e.id)}')">Ver/QR</button> <button onclick="preMtto('${esc(e.id)}')">Mtto</button> <button onclick="preOT('${esc(e.id)}')">OT</button></td></tr>`}).join(''); }
function renderProximos(){ const rows=[...equipos].sort((a,b)=>daysTo(a.proximo||addDays(a.ultimo,a.frecuencia))-daysTo(b.proximo||addDays(b.ultimo,b.frecuencia))).slice(0,12); $('tablaProximos').innerHTML=rows.map(e=>{const p=e.proximo||addDays(e.ultimo,e.frecuencia),[t,c]=estado(e); return `<tr><td>${esc(e.codigo)}</td><td>${esc(e.nombre)}</td><td>${esc(e.area)}</td><td>${esc(p)}</td><td><span class="badge ${c}">${t}</span></td></tr>`}).join(''); }
function renderHistorial(){ const eq=$('histEquipo')?.value||''; const mes=$('histMes')?.value||''; const rows=mantenimientos.filter(m=>(!eq||m.equipoId===eq)&&(!mes||String(m.fecha).startsWith(mes))); $('tablaHistorial').innerHTML=rows.map(m=>`<tr><td>${esc(m.fecha)}</td><td>${esc(m.hora)}</td><td>${esc(m.codigo)}<br>${esc(m.equipo)}</td><td>${esc(m.tipo)}</td><td>${esc(m.tecnico)}</td><td>${esc(m.proximo)}</td><td>${(m.fotos||[]).map(u=>`<a href="${u}" target="_blank"><img class="photo" src="${u}"></a>`).join('')}</td><td>${esc(m.observaciones)}</td></tr>`).join(''); }
function renderProgramaciones(){ $('tablaProgramaciones').innerHTML=programaciones.map(p=>`<tr><td>${esc(p.fecha)}</td><td>${esc(p.codigo)}<br>${esc(p.equipo)}</td><td>${esc(p.tipo)}</td><td>${esc(p.responsable)}</td><td><span class="badge ${p.estatus==='Realizado'?'done':'open'}">${esc(p.estatus||'Programado')}</span></td><td><button onclick="marcarProg('${p.id}')">Realizado</button></td></tr>`).join(''); }
function renderOT(){ $('tablaOT').innerHTML=ots.map(o=>`<tr><td>${esc(o.folio)}</td><td>${esc(o.fecha)}</td><td>${esc(o.codigo)}<br>${esc(o.equipo)}</td><td>${esc(o.prioridad)}</td><td><span class="badge ${o.estatus==='Cerrada'?'done':'open'}">${esc(o.estatus)}</span></td><td><button onclick="cerrarOT('${o.id}')">Cerrar</button> <button onclick="verOT('${o.id}')">Ver</button></td></tr>`).join(''); }
function renderAreas(){ $('listaAreas').innerHTML=[...new Set(areas.concat(equipos.map(e=>e.area).filter(Boolean)))].sort().map(a=>`<span class="areaChip">${esc(a)}</span>`).join(''); }
function renderCharts(){ let ok=0,prox=0,venc=0; equipos.forEach(e=>{const c=estado(e)[1]; if(c==='ok')ok++; if(c==='prox')prox++; if(c==='venc')venc++;}); chart('chartEstado','doughnut',{labels:['Correctos','Próximos','Vencidos'],datasets:[{data:[ok,prox,venc],backgroundColor:['#22c55e','#f59e0b','#ef4444']}]}); const meses={}; mantenimientos.forEach(m=>{const k=String(m.fecha||'').slice(0,7); if(k)meses[k]=(meses[k]||0)+1;}); chart('chartMes','bar',{labels:Object.keys(meses).sort(),datasets:[{label:'Mantenimientos',data:Object.keys(meses).sort().map(k=>meses[k]),backgroundColor:'#0052bd'}]}); }
function chart(id,type,data){ const ctx=$(id); if(!ctx)return; if(charts[id])charts[id].destroy(); charts[id]=new Chart(ctx,{type,data,options:{responsive:true,plugins:{legend:{position:'bottom'}}}}); }

function getEq(id){ return equipos.find(e=>e.id===id||e.codigo===id); }
function preMtto(id){ show('registrar',document.querySelectorAll('.nav')[3]); $('mttoEquipo').value=id; const e=getEq(id); $('mttoProximo').value=addDays(today(), e?.frecuencia||30); }
function preOT(id){ show('ots',document.querySelectorAll('.nav')[4]); $('otEquipo').value=id; }
function verEquipo(id){ const e=getEq(id); if(!e)return; const [t,c]=estado(e); $('modalBody').innerHTML=`<h2>${esc(e.nombre)}</h2><div class="qrbox"><div><p><b>Código:</b> ${esc(e.codigo)}</p><p><b>Área:</b> ${esc(e.area)}</p><p><b>Ubicación:</b> ${esc(e.ubicacion)}</p><p><b>Serie:</b> ${esc(e.serie)}</p><p><b>Modelo:</b> ${esc(e.modelo)}</p><p><b>Estado:</b> <span class="badge ${c}">${t}</span></p></div><div id="qr" class="qrCanvas"></div></div>`; modal.showModal(); setTimeout(()=>new QRCode($('qr'),{text:'HACS|'+e.codigo,width:180,height:180}),100); }
function abrirEquipo(){ $('modalBody').innerHTML=`<h2>Agregar equipo</h2><form method="dialog" class="formgrid" onsubmit="guardarEquipo(event)"><input id="neCodigo" placeholder="Código" required><input id="neNombre" placeholder="Equipo" required><input id="neArea" placeholder="Área"><input id="neUbic" placeholder="Ubicación"><input id="neSerie" placeholder="Serie"><input id="neModelo" placeholder="Modelo"><input id="neFreq" type="number" value="30" placeholder="Frecuencia días"><button>Guardar</button></form>`; modal.showModal(); }
async function guardarEquipo(ev){ ev.preventDefault(); const codigo=$('neCodigo').value.trim(); const id=codigo.replace(/[\/\.#\$\[\]]/g,'-'); await fs.collection('equipos').doc(id).set({codigo,nombre:$('neNombre').value,area:$('neArea').value,ubicacion:$('neUbic').value,serie:$('neSerie').value,modelo:$('neModelo').value,frecuencia:Number($('neFreq').value||30),creado:new Date().toISOString()},{merge:true}); modal.close(); }
async function agregarArea(){ const a=$('nuevaArea').value.trim(); if(!a)return; await fs.collection('areas').doc(a.replace(/[\/\.#\$\[\]]/g,'-')).set({nombre:a}); $('nuevaArea').value=''; }
async function programarMtto(ev){ ev.preventDefault(); const e=getEq($('progEquipo').value); if(!e)return alert('Seleccione equipo'); await fs.collection('programaciones').add({equipoId:e.id,codigo:e.codigo,equipo:e.nombre,fecha:$('progFecha').value,tipo:$('progTipo').value,responsable:$('progResp').value,observaciones:$('progObs').value,estatus:'Programado',creado:new Date().toISOString()}); alert('Mantenimiento programado'); ev.target.reset(); $('progFecha').value=today(); }
async function marcarProg(id){ await fs.collection('programaciones').doc(id).set({estatus:'Realizado',actualizado:new Date().toISOString()},{merge:true}); }
async function uploadFotos(files,docId){ const urls=[]; for(const f of files){ const ref=st.ref().child(`evidencias/${docId}/${Date.now()}_${f.name}`); await ref.put(f); urls.push(await ref.getDownloadURL()); } return urls; }
async function registrarMtto(ev){ ev.preventDefault(); const e=getEq($('mttoEquipo').value); if(!e)return alert('Seleccione equipo'); const base={equipoId:e.id,codigo:e.codigo,equipo:e.nombre,fecha:$('mttoFecha').value,hora:nowTime(),tipo:$('mttoTipo').value,tecnico:$('mttoTecnico').value||$('usuarioActual').value,proximo:$('mttoProximo').value,observaciones:$('mttoObs').value,creado:new Date().toISOString(),fotos:[]}; const ref=await fs.collection('mantenimientos').add(base); const fotos=await uploadFotos($('mttoFotos').files,ref.id); await ref.set({fotos},{merge:true}); await fs.collection('equipos').doc(e.id).set({ultimo:base.fecha,proximo:base.proximo||addDays(base.fecha,e.frecuencia||30)},{merge:true}); alert('Mantenimiento registrado y sincronizado'); ev.target.reset(); $('mttoFecha').value=today(); }
async function crearOT(ev){ ev.preventDefault(); const e=getEq($('otEquipo').value); if(!e)return alert('Seleccione equipo'); const folio='OT-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+String(ots.length+1).padStart(4,'0'); await fs.collection('ots').add({folio,equipoId:e.id,codigo:e.codigo,equipo:e.nombre,fecha:$('otFecha').value,prioridad:$('otPrioridad').value,solicita:$('otSolicita').value||$('usuarioActual').value,descripcion:$('otDesc').value,estatus:'Abierta',creado:new Date().toISOString()}); alert('OT creada: '+folio); ev.target.reset(); $('otFecha').value=today(); }
async function cerrarOT(id){ await fs.collection('ots').doc(id).set({estatus:'Cerrada',cierre:new Date().toISOString()},{merge:true}); }
function verOT(id){ const o=ots.find(x=>x.id===id); if(!o)return; $('modalBody').innerHTML=`<h2>${esc(o.folio)}</h2><p><b>Equipo:</b> ${esc(o.codigo)} - ${esc(o.equipo)}</p><p><b>Fecha:</b> ${esc(o.fecha)}</p><p><b>Prioridad:</b> ${esc(o.prioridad)}</p><p><b>Solicita:</b> ${esc(o.solicita)}</p><p><b>Estatus:</b> ${esc(o.estatus)}</p><p><b>Descripción:</b><br>${esc(o.descripcion)}</p>`; modal.showModal(); }
function generarReporte(){ const eq=$('repEquipo').value, mes=$('repMes').value; const rows=mantenimientos.filter(m=>(!eq||m.equipoId===eq)&&(!mes||String(m.fecha).startsWith(mes))); $('reporteOut').innerHTML=`<h3>Reporte de mantenimientos</h3><p><b>Total:</b> ${rows.length}</p><table><thead><tr><th>Fecha</th><th>Equipo</th><th>Tipo</th><th>Técnico</th><th>Observaciones</th></tr></thead><tbody>${rows.map(m=>`<tr><td>${esc(m.fecha)}</td><td>${esc(m.codigo)} - ${esc(m.equipo)}</td><td>${esc(m.tipo)}</td><td>${esc(m.tecnico)}</td><td>${esc(m.observaciones)}</td></tr>`).join('')}</tbody></table>`; }
function exportarExcel(){ const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(equipos),'Equipos'); XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(mantenimientos),'Historial'); XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(programaciones),'Programaciones'); XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(ots),'OT'); const resumen=[{Concepto:'Equipos',Total:equipos.length},{Concepto:'Mantenimientos',Total:mantenimientos.length},{Concepto:'Programaciones',Total:programaciones.length},{Concepto:'OT',Total:ots.length}]; XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(resumen),'Resumen'); XLSX.writeFile(wb,'HACS_Mantenimiento_Dinamico.xlsx'); }

render();
