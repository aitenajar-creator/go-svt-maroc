const p=new URLSearchParams(location.search);
const category=p.get('category')||'learning',task=p.get('task')||'';
const url='index.html?studentCategory='+encodeURIComponent(category)+'&studentTask='+encodeURIComponent(task)+'#student-space';
document.getElementById('open-task').href=url;
location.replace(url);
