(()=>{'use strict';
const root=document.getElementById('membrane-transport-simulation');
if(!root||root.dataset.initialized==='true')return;
root.dataset.initialized='true';
const $=id=>document.getElementById(id);
const left=$('membrane-left-concentration'),right=$('membrane-right-concentration');
const copy={
 ar:{left:'الماء يميل إلى الانتقال نحو الجانب الأيسر',right:'الماء يميل إلى الانتقال نحو الجانب الأيمن',equal:'لا يوجد اتجاه صافٍ مفضل للماء في هذا النموذج',equalText:'تركيز المذاب متساوٍ في الجانبين؛ لذلك لا يظهر اتجاه صافٍ مفضل للماء في النموذج.',toward:'؛ لذلك يكون اتجاه الحركة الصافية للماء نحوه، وفق شروط النموذج.'},
 fr:{left:'L’eau tend à se déplacer vers le côté gauche',right:'L’eau tend à se déplacer vers le côté droit',equal:'Aucun sens net de déplacement de l’eau n’est privilégié dans ce modèle',equalText:'La concentration en soluté est identique des deux côtés ; le modèle ne privilégie donc aucun flux net d’eau.',toward:' ; le flux net d’eau tend donc vers ce côté, selon les hypothèses du modèle.'},
 en:{left:'Water tends to move toward the left side',right:'Water tends to move toward the right side',equal:'No net direction of water movement is favoured in this model',equalText:'Solute concentration is equal on both sides, so this model shows no preferred net water movement.',toward:'; therefore net water movement tends toward that side under the model assumptions.'}
};
const lang=()=>copy[(document.documentElement.lang||'ar').slice(0,2)]||copy.ar;
function update(){
 const a=Number(left.value),b=Number(right.value),t=lang();
 $('membrane-left-value').textContent=String(a);$('membrane-right-value').textContent=String(b);
 $('membrane-left-readout').textContent=String(a);$('membrane-right-readout').textContent=String(b);
 $('membrane-left-solute').textContent='● '.repeat(a).trim()||'○';
 $('membrane-right-solute').textContent='● '.repeat(b).trim()||'○';
 $('membrane-left-water').style.height=(35+Math.max(0,a-b)*2.5)+'%';
 $('membrane-right-water').style.height=(35+Math.max(0,b-a)*2.5)+'%';
 let direction,explanation;
 if(a===b){direction=t.equal;explanation=t.equalText;}
 else if(a>b){direction=t.left;explanation=(document.documentElement.lang||'ar').startsWith('ar')?'الجانب الأيسر أعلى تركيزاً بالمذاب'+t.toward:(document.documentElement.lang||'ar').startsWith('fr')?'Le côté gauche est plus concentré en soluté'+t.toward:'The left side has the higher solute concentration'+t.toward;}
 else{direction=t.right;explanation=(document.documentElement.lang||'ar').startsWith('ar')?'الجانب الأيمن أعلى تركيزاً بالمذاب'+t.toward:(document.documentElement.lang||'ar').startsWith('fr')?'Le côté droit est plus concentré en soluté'+t.toward:'The right side has the higher solute concentration'+t.toward;}
 $('membrane-direction').textContent=direction;$('membrane-explanation').textContent=explanation;
 root.dataset.direction=a===b?'balanced':a>b?'left':'right';
 left.setAttribute('aria-valuetext',String(a));right.setAttribute('aria-valuetext',String(b));
}
left.addEventListener('input',update);right.addEventListener('input',update);
$('membrane-reset').addEventListener('click',()=>{left.value='8';right.value='3';update();});
$('membrane-equalize').addEventListener('click',()=>{right.value=left.value;update();});
const observer=new MutationObserver(records=>{if(records.some(r=>r.attributeName==='lang'))update();});
observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
update();
})();