(function(){
 const search=document.getElementById('pexam-search');
 if(search){const empty=document.getElementById('pexam-empty-state');search.addEventListener('input',function(){const q=this.value.trim().toLocaleLowerCase();const cards=Array.from(document.querySelectorAll('.pexam-resource'));cards.forEach(card=>{card.hidden=!!q&&!card.textContent.toLocaleLowerCase().includes(q)});const sections=Array.from(document.querySelectorAll('.pexam-section'));sections.forEach(section=>{section.hidden=!!q&&!Array.from(section.querySelectorAll('.pexam-resource')).some(card=>!card.hidden)});if(empty)empty.hidden=!q||cards.some(card=>!card.hidden);});}
 const platform=document.querySelector('.pexam-shell'),backdrop=document.querySelector('.sp-nav-backdrop');
 const toggle=document.createElement('button');toggle.className='sp-icon-button sp-mobile-menu';toggle.type='button';toggle.setAttribute('aria-label','فتح قائمة التنقل');toggle.textContent='☰';document.querySelector('.pexam-topbar').prepend(toggle);
 function close(){platform.classList.remove('sp-sidebar-open')}
 toggle.addEventListener('click',()=>platform.classList.toggle('sp-sidebar-open'));
 backdrop.addEventListener('click',close);
 document.querySelectorAll('.pexam-sidebar a').forEach(a=>a.addEventListener('click',close));
})();
