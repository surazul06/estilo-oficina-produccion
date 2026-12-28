// No fetch handler, credentials or inventory data. Only focus the alert inbox.
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  const tab=tabs.find(c=>new URL(c.url).origin===self.location.origin&&new URL(c.url).pathname==='/')
  if(tab){
   await tab.focus()
   tab.postMessage('eo100:alertas')
  }else await self.clients.openWindow('/#/equipo')
 })())
})
