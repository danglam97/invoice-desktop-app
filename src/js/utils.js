export const formatCurrency=(value)=>`${new Intl.NumberFormat('vi-VN').format(Number(value)||0)} đ`;
export const formatNumber=(value)=>new Intl.NumberFormat('vi-VN').format(Number(value)||0);
export const formatDate=(value,withTime=false)=>{const date=new Date(value);if(Number.isNaN(date.getTime()))return '—';return new Intl.DateTimeFormat('vi-VN',withTime?{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}:{day:'2-digit',month:'2-digit',year:'numeric'}).format(date)};
export const formatInvoiceDate=(value)=>{const date=new Date(value);if(Number.isNaN(date.getTime()))return '—';const parts=Object.fromEntries(new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).filter((part)=>part.type!=='literal').map((part)=>[part.type,part.value]));return `${parts.hour}:${parts.minute} ${parts.day}/${parts.month}/${parts.year}`};
export const localDate=(value)=>{const d=new Date(value);const offset=d.getTimezoneOffset()*60000;return new Date(d-offset).toISOString().slice(0,10)};
export const escapeHtml=(value='')=>String(value).replace(/[&<>'"]/g,(char)=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
export const uid=(prefix='ITEM')=>`${prefix}${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2,6).toUpperCase()}`;
export const nextInvoiceId=(invoices)=>{const max=invoices.reduce((n,item)=>Math.max(n,Number(String(item.id).replace(/\D/g,''))||0),0);return `HD${String(max+1).padStart(6,'0')}`};
export const sum=(items,selector=(x)=>x)=>items.reduce((total,item)=>total+(Number(selector(item))||0),0);
