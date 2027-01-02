(function(){
      const inviteButton = document.getElementById('tc-invite-friends');
      if (!inviteButton) return;
      inviteButton.addEventListener('click', async function(){
        const inviteUrl = new URL('teacher-community.html', window.location.href).href;
        const inviteData = {
          title: 'مجتمع الأساتذة | GO SVT Maroc',
          text: 'أدعوك للانضمام إلى مجتمع الأساتذة في GO SVT Maroc، فضاء لتبادل الموارد والدروس والوثائق التربوية.',
          url: inviteUrl
        };
        try {
          if (navigator.share) {
            await navigator.share(inviteData);
          } else if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(inviteUrl);
            window.alert('تم نسخ رابط مجتمع الأساتذة. أرسله إلى أصدقائك وزملائك.');
          } else {
            window.prompt('انسخ رابط مجتمع الأساتذة وأرسله إلى أصدقائك:', inviteUrl);
          }
        } catch (error) {
          if (error && error.name !== 'AbortError') {
            window.prompt('انسخ رابط مجتمع الأساتذة وأرسله إلى أصدقائك:', inviteUrl);
          }
        }
      });
    })();
