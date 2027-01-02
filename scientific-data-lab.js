(()=>{'use strict';
const root=document.getElementById('scientific-data-lab');
if(!root||root.dataset.initialized==='true')return;
root.dataset.initialized='true';
const $=id=>document.getElementById(id);
const input=$('science-data-input'),table=$('science-data-table'),chart=$('science-data-chart'),status=$('science-data-status'),stats=$('science-data-stats'),summary=$('science-data-summary');
const sample='اليوم\tطول البادرة (mm)\n1\t3.2\n2\t4.1\n3\t5.0\n4\t6.4\n5\t7.1\n6\t8.3\n7\t9.0';
const translations={
 ar:{x:'المتغير المستقل',y:'المتغير المقاس',n:'عدد القيم',mean:'المتوسط الحسابي',median:'الوسيط',min:'القيمة الصغرى',max:'القيمة الكبرى',range:'المدى',sd:'الانحراف المعياري (مجتمع)',cv:'معامل الاختلاف',slope:'ميل الاتجاه الخطي',r:'معامل الارتباط',empty:'أدخل ثلاث قيم صحيحة على الأقل في عمودين.',invalid:'تعذر تحليل البيانات. تحقق من وجود عمودين رقميين وفواصل صحيحة.',ok:'تم تحليل البيانات وتحديث الجدول والمؤشرات والرسم.',few:'البيانات قليلة؛ يلزم ثلاث نقاط على الأقل لعرض التحليل التعليمي.',trend:'اتجاه خطي وصفي',positive:'علاقة طردية خطية',negative:'علاقة عكسية خطية',weak:'ارتباط خطي ضعيف',moderate:'ارتباط خطي متوسط',strong:'ارتباط خطي قوي',none:'لا يظهر ارتباط خطي واضح',sample:'تم تحميل بيانات توضيحية افتراضية عن نمو بادرات عبر سبعة أيام؛ ليست قياسات تجريبية.',custom:'بيانات المستخدم: لم يتم التحقق من مصدرها أو طريقة جمعها.',download:'تنزيل CSV',calculate:'تحليل البيانات',load:'تحميل المثال',placeholder:'ألصق جدولاً من عمودين؛ استخدم Tab أو فاصلة منقوطة بين العمودين، وسطرًا لكل مشاهدة.',rowError:'يوجد في أحد الصفوف عنصر ناقص أو غير رقمي.',columnError:'يجب أن يحتوي كل صف على عمودين بالضبط.',headerError:'يجب أن يتضمن السطر الأول قيمتين رقميتين أو اسمي عمودين.',quoteError:'يوجد اقتباس نصي غير مغلق في الجدول.',chart:'تمثيل القيم والعلاقة بين المتغيرين',axisX:'المتغير المستقل',axisY:'المتغير المقاس',interpret:'التفسير',formula:'المتوسط = مجموع القيم ÷ عددها. الانحراف المعياري وصفي للمجموعة المدخلة. الارتباط لا يثبت السببية، وحدود قوة الارتباط تقريبية تعليمية.',na:'—'},
 fr:{x:'Variable indépendante',y:'Variable mesurée',n:'Effectif',mean:'Moyenne',median:'Médiane',min:'Minimum',max:'Maximum',range:'Étendue',sd:'Écart-type (population)',cv:'Coefficient de variation',slope:'Pente linéaire',r:'Corrélation linéaire',empty:'Saisissez au moins trois observations valides dans deux colonnes.',invalid:'Analyse impossible. Vérifiez les deux colonnes numériques et les séparateurs.',ok:'Données analysées : tableau, indicateurs et graphique actualisés.',few:'Au moins trois points sont nécessaires pour cette analyse pédagogique.',trend:'Tendance linéaire descriptive',positive:'Relation linéaire positive',negative:'Relation linéaire négative',weak:'Corrélation linéaire faible',moderate:'Corrélation linéaire modérée',strong:'Corrélation linéaire forte',none:'Pas de corrélation linéaire nette',sample:'Exemple fictif de croissance de plantules sur sept jours ; ce ne sont pas des mesures expérimentales.',custom:'Données utilisateur : leur source et leur méthode de collecte ne sont pas vérifiées.',download:'Exporter CSV',calculate:'Analyser les données',load:'Charger l’exemple',placeholder:'Collez un tableau à deux colonnes ; Tab ou point-virgule entre colonnes, une observation par ligne.',rowError:'Une ligne contient une valeur manquante ou non numérique.',columnError:'Chaque ligne doit contenir exactement deux colonnes.',headerError:'La première ligne doit contenir deux valeurs numériques ou deux noms de colonnes.',quoteError:'Guillemet non fermé dans le tableau.',chart:'Représentation des valeurs et de leur relation',axisX:'Variable indépendante',axisY:'Variable mesurée',interpret:'Interprétation',formula:'Moyenne = somme des valeurs ÷ effectif. L’écart-type décrit les données saisies. Une corrélation ne prouve pas une causalité ; les seuils de force sont des repères pédagogiques approximatifs.',na:'—'},
 en:{x:'Independent variable',y:'Measured variable',n:'Observations',mean:'Mean',median:'Median',min:'Minimum',max:'Maximum',range:'Range',sd:'Standard deviation (population)',cv:'Coefficient of variation',slope:'Linear trend slope',r:'Correlation coefficient',empty:'Enter at least three valid observations in two columns.',invalid:'Could not parse the data. Check for two numeric columns and valid separators.',ok:'Data analysed; table, indicators and chart updated.',few:'At least three points are required for this educational analysis.',trend:'Descriptive linear trend',positive:'Positive linear association',negative:'Negative linear association',weak:'Weak linear correlation',moderate:'Moderate linear correlation',strong:'Strong linear correlation',none:'No clear linear correlation',sample:'Illustrative synthetic seedling-growth dataset over seven days; these are not experimental measurements.',custom:'User-provided data: its source and collection method have not been verified.',download:'Download CSV',calculate:'Analyse data',load:'Load example',placeholder:'Paste a two-column table; use Tab or semicolon between columns, one observation per line.',rowError:'A row contains a missing or non-numeric value.',columnError:'Each row must contain exactly two columns.',headerError:'The first row must contain either two numeric values or two column names.',quoteError:'Unclosed quotation mark in the table.',chart:'Plot of values and the relationship between variables',axisX:'Independent variable',axisY:'Measured variable',interpret:'Interpretation',formula:'Mean = sum of values ÷ count. Standard deviation describes only the entered dataset. Correlation does not establish causation; strength bands are approximate teaching heuristics.',na:'—'}
};
let rows=[],lastSource='sample';
const locale=()=>translations[(document.documentElement.lang||'ar').toLowerCase().slice(0,2)]||translations.ar;
const fmt=n=>new Intl.NumberFormat(document.documentElement.lang||'ar',{maximumFractionDigits:3}).format(n);
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.setAttribute('class',cls);if(text!==undefined)el.textContent=text;return el;}
function splitRow(line,delimiter){
 const cells=[];let cell='',quoted=false;
 for(let i=0;i<line.length;i++){const ch=line[i];if(ch==='"'&&quoted&&line[i+1]==='"'){cell+='"';i++;continue;}if(ch==='"'){quoted=!quoted;continue;}if(ch===delimiter&&!quoted){cells.push(cell.trim());cell='';continue;}cell+=ch;}
 if(quoted)return {error:'quote'};cells.push(cell.trim());return {cells};
}
function detectDelimiter(line){
 const counts={'\\t':0,';':0,',':0};let quoted=false;
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(ch==='"'&&quoted&&line[i+1]==='"'){i++;continue;}
  if(ch==='"'){quoted=!quoted;continue;}
  if(!quoted&&Object.prototype.hasOwnProperty.call(counts,ch))counts[ch]++;
 }
 return ['\\t',';',','].reduce((best,key)=>counts[key]>counts[best]?key:best,',');
}
function numericCell(raw,decimalComma){
 const value=String(raw).trim();if(!value)return NaN;
 if(decimalComma&&/^[+-]?\d+(,\d+)?$/.test(value))return Number(value.replace(',','.'));
 if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value))return NaN;
 return Number(value);
}
let columnLabels={x:'X',y:'Y'},parseError='';
function parse(){
 const raw=input.value.trim();parseError='';columnLabels={x:locale().x,y:locale().y};if(!raw)return [];
 const lines=raw.split(/\r?\n/).filter(line=>line.trim()),first=lines[0];
 const delimiter=first.includes('\t')?'\t':(first.includes(';')?';':',');const decimalComma=delimiter==='\t'||delimiter===';';
 const parsed=[],firstRow=splitRow(first,delimiter);if(firstRow.error){parseError=locale().quoteError;return [];}
 if(firstRow.cells.length!==2){parseError=locale().columnError;return [];}
 const firstX=numericCell(firstRow.cells[0],decimalComma),firstY=numericCell(firstRow.cells[1],decimalComma);let start=0;
 if(!Number.isFinite(firstX)&&!Number.isFinite(firstY)){columnLabels={x:firstRow.cells[0]||locale().x,y:firstRow.cells[1]||locale().y};start=1;}
 else if(Number.isFinite(firstX)&&Number.isFinite(firstY)){parsed.push({x:firstX,y:firstY});start=1;}
 else{parseError=locale().headerError;return [];}
 for(let i=start;i<lines.length;i++){const row=splitRow(lines[i],delimiter);if(row.error){parseError=locale().quoteError+' ('+(i+1)+')';return [];}if(row.cells.length!==2){parseError=locale().columnError+' ('+(i+1)+')';return [];}const x=numericCell(row.cells[0],decimalComma),y=numericCell(row.cells[1],decimalComma);if(!Number.isFinite(x)||!Number.isFinite(y)){parseError=locale().rowError+' ('+(i+1)+')';return [];}parsed.push({x,y});}
 return parsed;
}

function statsFor(data){
 const ys=data.map(d=>d.y),xs=data.map(d=>d.x),sum=ys.reduce((a,b)=>a+b,0),mean=sum/ys.length,sorted=[...ys].sort((a,b)=>a-b);
 const median=sorted.length%2?sorted[(sorted.length-1)/2]:(sorted[sorted.length/2-1]+sorted[sorted.length/2])/2;
 const variance=ys.reduce((a,v)=>a+(v-mean)**2,0)/ys.length,sd=Math.sqrt(variance);
 const xMean=xs.reduce((a,b)=>a+b,0)/xs.length, cov=data.reduce((a,d)=>a+(d.x-xMean)*(d.y-mean),0)/data.length;
 const xSd=Math.sqrt(xs.reduce((a,v)=>a+(v-xMean)**2,0)/data.length),slope=xSd?cov/(xSd*xSd):NaN;
 const r=xSd&&sd?cov/(xSd*sd):NaN;
 return {n:ys.length,mean,median,min:Math.min(...ys),max:Math.max(...ys),range:Math.max(...ys)-Math.min(...ys),sd,cv:mean!==0?sd/Math.abs(mean)*100:NaN,slope,r};
}
function renderTable(data){
 table.replaceChildren();const head=node('tr');['#',columnLabels.x,columnLabels.y].forEach(v=>head.append(node('th','',v)));const thead=node('thead');thead.append(head);table.append(thead);
 const body=node('tbody');data.forEach((d,i)=>{const tr=node('tr');tr.append(node('th','',String(i+1)),node('td','',fmt(d.x)),node('td','',fmt(d.y)));body.append(tr);});table.append(body);
}

function renderChart(data,s){
 chart.replaceChildren();const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 760 340');svg.setAttribute('role','img');svg.setAttribute('aria-label',locale().chart);
 const add=(tag,attrs,text,parent=svg)=>{const el=document.createElementNS(ns,tag);Object.entries(attrs||{}).forEach(([k,v])=>el.setAttribute(k,String(v)));if(text!==undefined)el.textContent=text;parent.append(el);return el;};
 const left=76,right=28,top=24,bottom=62,w=760-left-right,h=340-top-bottom;
 const minX=Math.min(...data.map(d=>d.x)),maxX=Math.max(...data.map(d=>d.x)),minY=Math.min(...data.map(d=>d.y)),maxY=Math.max(...data.map(d=>d.y));
 const px=x=>left+(maxX===minX?.5:(x-minX)/(maxX-minX))*w,py=y=>top+h-(maxY===minY?.5:(y-minY)/(maxY-minY))*h;
 for(let i=0;i<=4;i++){
  const y=top+h*i/4,x=left+w*i/4;
  add('line',{x1:left,y1:y,x2:left+w,y2:y,class:'gs-data-gridline'});
  add('text',{x:left-12,y:y+4,'text-anchor':'end',class:'gs-data-tick'},fmt(maxY-(maxY-minY)*i/4));
  add('line',{x1:x,y1:top+h,x2:x,y2:top+h+5,class:'gs-data-axis'});
  add('text',{x,y:top+h+22,'text-anchor':'middle',class:'gs-data-tick'},fmt(maxX===minX?minX:minX+(maxX-minX)*i/4));
 }
 add('line',{x1:left,y1:top+h,x2:left+w,y2:top+h,class:'gs-data-axis'});add('line',{x1:left,y1:top,x2:left,y2:top+h,class:'gs-data-axis'});
 data.forEach(d=>{
  const point=add('circle',{cx:px(d.x),cy:py(d.y),r:5,class:'gs-data-point',tabindex:0});
  add('title',{},columnLabels.x+': '+fmt(d.x)+' · '+columnLabels.y+': '+fmt(d.y),point);
 });
 if(Number.isFinite(s.slope)){
  const xMean=data.reduce((sum,d)=>sum+d.x,0)/data.length,intercept=s.mean-s.slope*xMean;
  add('line',{x1:px(minX),y1:py(intercept+s.slope*minX),x2:px(maxX),y2:py(intercept+s.slope*maxX),class:'gs-data-trend'});
 }
 add('text',{x:left+w/2,y:332,'text-anchor':'middle',class:'gs-data-label'},columnLabels.x);
 add('text',{x:18,y:top+h/2,transform:'rotate(-90 18 '+(top+h/2)+')','text-anchor':'middle',class:'gs-data-label'},columnLabels.y);
 chart.append(svg);
}
function interpretation(r){const t=locale();if(!Number.isFinite(r))return t.none;const a=Math.abs(r),direction=r>0?t.positive:t.negative;if(a<.3)return t.weak;if(a<.7)return t.moderate+' · '+direction;return t.strong+' · '+direction;}
function renderStats(s){
 const t=locale(),items=[['n',s.n],['mean',s.mean],['median',s.median],['min',s.min],['max',s.max],['range',s.range],['sd',s.sd],['cv',s.cv],['slope',s.slope],['r',s.r]];
 stats.replaceChildren();items.forEach(([key,value])=>{const card=node('div','gs-data-stat');card.append(node('span','',t[key]),node('strong','',typeof value==='number'&&Number.isFinite(value)?(key==='n'?String(value):fmt(value)+(key==='cv'?'%':'')):t.na));stats.append(card);});
 summary.replaceChildren();summary.append(node('strong','',t.interpret),node('p','',interpretation(s.r)),node('small','',t.formula));
}
function analyse(){
 const t=locale();rows=parse();
 if(parseError){table.replaceChildren();stats.replaceChildren();chart.replaceChildren();summary.replaceChildren();status.textContent=parseError;status.dataset.state='warning';return;}
 if(rows.length<3){table.replaceChildren();stats.replaceChildren();chart.replaceChildren();summary.replaceChildren();status.textContent=rows.length?t.few:t.empty;status.dataset.state='warning';return;}
 const s=statsFor(rows);renderTable(rows);renderStats(s);renderChart(rows,s);status.textContent=lastSource==='sample'?t.sample:t.ok;status.dataset.state='success';
}

function setLanguage(){
 const t=locale();$('science-data-calculate').textContent=t.calculate;$('science-data-sample').textContent=t.load;$('science-data-export').textContent=t.download;input.placeholder=t.placeholder;
 $('science-data-chart-title').textContent=t.chart;
 if(rows.length>=3){renderTable(rows);renderStats(statsFor(rows));renderChart(rows,statsFor(rows));}
}
$('science-data-calculate').addEventListener('click',()=>{lastSource='custom';analyse();});
$('science-data-sample').addEventListener('click',()=>{input.value=sample;lastSource='sample';analyse();if(rows.length>=3)status.textContent=locale().sample;});
$('science-data-export').addEventListener('click',()=>{
 if(rows.length<3){analyse();return;}
 const csvCell=value=>'"'+String(value).replace(/"/g,'""')+'"';
 const provenance=lastSource==='sample'?'synthetic illustrative dataset':'user-provided data; source and collection method not verified';
 const content='\ufeff# provenance: '+provenance+'\r\n'+csvCell(columnLabels.x)+','+csvCell(columnLabels.y)+'\r\n'+rows.map(d=>[d.x,d.y].join(',')).join('\r\n');
 const blob=new Blob([content],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='go-svt-scientific-data.csv';document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
});
input.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){lastSource='custom';analyse();}});
input.value=sample;setLanguage();analyse();status.textContent=locale().sample;
new MutationObserver(records=>{if(records.some(r=>r.attributeName==='lang'))setLanguage();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
})();