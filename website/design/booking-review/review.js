/* Review interactions only; all content is synthetic. No source writes. */
let reviewAttentionOnly=false;
const reviewOpenIds=new Set();
const reviewOpenCategories=new Set(['accommodation','activities']);
function reviewState(record){
 const states={not_booked:['Not booked','尚未预订'],waiting:['Not on sale yet','尚未开售'],booked:['Booked','已预订'],onsite:['On-site · optional','现场购票 · 可选'],unknown:['Check status','需核实状态']};
 return text(states[record.state]??states.unknown);
}
function reviewCard(record){
 let card='';
 if(record.kind==='flight')card=flightCards(tripData.sections.bookings.flights[record.index].date);
 else if(record.kind==='hotel'){
  const name='Example Xiamen hotel',stay={name,...tripData.sections.stays[name]};
  card=accommodationWidget(stay,lineIcon('bed')+'<span><strong>'+esc(stayName(stay))+' '+local('(4 nights)','（4晚）')+'</strong> <span class="stay-status">'+local('Prepaid','已预付')+' <span class="stay-separator" aria-hidden="true">·</span></span> '+stayAmenities(stay.amenities)+'</span>',{context:'bookings'});
 }else{
  const missing=record.kind==='missing';
  card='<details class="'+(missing?'review-missing-card':'review-reservation')+'"><summary class="review-card-summary">'+
   '<span class="review-card-icon">'+lineIcon(record.icon)+'</span><span class="review-card-copy"><strong>'+esc(text(record.title))+'</strong><small>'+esc(text(record.date))+' · <span class="review-state'+(record.action?' is-missing':'')+'">'+esc(reviewState(record))+'</span></small></span><span class="review-chevron" aria-hidden="true"></span></summary>'+
   '<div class="review-card-body"><p>'+esc(text(record.body))+'</p>'+
   '<button type="button" class="action" data-review-demo>'+local('View day','查看当天行程')+'</button></div></details>';
 }
 return '<div class="review-record" id="booking-'+esc(record.id)+'" data-review-record="'+esc(record.id)+'">'+card+'</div>';
}
function reviewSection(section){
 const all=reviewRecords.filter(record=>record.category===section.key),visible=all.filter(record=>!reviewAttentionOnly||record.action);
 const count=all.length,missing=all.filter(record=>record.action).length;
 const label=local(count+' '+(count===1?'item':'items'),count+'项安排');
 const attention=missing?'<span class="review-missing-count">'+missing+local(' to arrange','项待安排')+'</span>':'';
 const content=visible.length?visible.map(reviewCard).join(''):'<p class="review-empty">'+local('Nothing to arrange here.','此分类暂无待安排事项。')+'</p>';
 if(reviewLayout==='compact')return '<details class="review-category" id="section-'+section.key+'" data-review-category="'+section.key+'"'+(reviewOpenCategories.has(section.key)?' open':'')+'><summary>'+lineIcon(section.icon)+'<span class="review-category-name">'+esc(text(section.name))+'<small>'+esc(label)+'</small></span>'+attention+'<span class="review-chevron" aria-hidden="true"></span></summary><div class="review-category-body">'+content+'</div></details>';
 return '<section class="review-section" id="section-'+section.key+'" aria-labelledby="heading-'+section.key+'"><div class="review-section-heading"><h3 id="heading-'+section.key+'">'+lineIcon(section.icon)+esc(text(section.name))+'<span class="section-count">'+count+'</span></h3>'+attention+'</div>'+content+'</section>';
}
function reviewContent(){
 const urgent=reviewRecords.filter(record=>record.action).length,waiting=reviewRecords.filter(record=>record.state==='waiting').length;
 return '<div class="review-options" aria-label="'+local('Compare booking layouts','对比预订布局')+'"><a href="../grouped/"'+(reviewLayout==='grouped'?' aria-current="page"':'')+'>'+local('A · Open sections','A · 展开分类')+'</a><a href="../compact/"'+(reviewLayout==='compact'?' aria-current="page"':'')+'>'+local('B · Collapsible sections','B · 折叠分类')+'</a></div>'+
  '<p class="review-topline">'+local('Design review · sample data','设计预览 · 示例数据')+'</p><h2 class="review-title">'+local('Bookings','预订')+'</h2><p class="review-meta">'+local('Coastal journey · 25 Dec–1 Jan · 4 travellers','海滨旅程 · 12月25日–1月1日 · 4位旅客')+'</p>'+
  '<div class="review-attention"><button type="button" data-review-attention aria-pressed="'+reviewAttentionOnly+'">'+lineIcon('check')+(reviewAttentionOnly?local('Show all bookings','显示全部预订'):urgent+local(' to arrange','项待安排'))+'</button><span class="review-later">'+waiting+local(' not on sale yet','项尚未开售')+'</span></div>'+
  (reviewLayout==='grouped'?'<nav class="review-jumps" aria-label="'+local('Booking sections','预订分类')+'">'+reviewSections.map(section=>'<a href="#section-'+section.key+'">'+lineIcon(section.icon)+esc(text(section.name))+'</a>').join('')+'</nav>':'<p class="review-note">'+local('Bookings that need arranging are open below.','待安排的预订分类已展开。')+'</p>')+
  reviewSections.map(reviewSection).join('')+
  '<section class="review-secondary" aria-label="'+local('Documents and spending','文件与支出')+'"><details><summary>'+local('Other travel documents','其他旅行文件')+'</summary><p class="review-note">'+local('No additional documents in this example.','本示例暂无其他文件。')+'</p></details><details><summary>'+local('Trip spending','旅行支出')+'</summary>'+bookingFinances()+'</details></section>'+
  '<p class="review-footnote">'+local('Sample names, dates, prices and booking states for layout review. Nothing here makes or changes a booking.','姓名、日期、金额与状态均为布局示例；此页面不会创建或更改预订。')+'</p>';
}
function reviewPaint(){
 panel.innerHTML=reviewContent();
 panel.querySelectorAll('[data-review-record]').forEach(record=>{const details=record.querySelector('details');if(details){details.open=reviewOpenIds.has(record.dataset.reviewRecord);details.addEventListener('toggle',()=>{if(details.open)reviewOpenIds.add(record.dataset.reviewRecord);else reviewOpenIds.delete(record.dataset.reviewRecord);});}});
 panel.querySelectorAll('[data-review-category]').forEach(category=>category.addEventListener('toggle',()=>{if(category.open)reviewOpenCategories.add(category.dataset.reviewCategory);else reviewOpenCategories.delete(category.dataset.reviewCategory);}));
 document.getElementById('appearance').setAttribute('aria-label',local('Switch appearance','切换显示主题'));
}
function reviewDemo(){
 const previous=document.activeElement,dialog=document.createElement('dialog');dialog.className='review-dialog';dialog.setAttribute('aria-labelledby','review-dialog-title');
 dialog.innerHTML='<h2 id="review-dialog-title">'+local('Design preview','设计预览')+'</h2><p>'+local('This is a sample action. The live version will open the recorded itinerary or authorised document.','这是示例操作，正式版本将打开已有行程或获准访问的文件。')+'</p><button type="button">'+local('Close','关闭')+'</button>';
 dialog.querySelector('button').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{dialog.remove();previous?.focus();},{once:true});document.body.append(dialog);dialog.showModal();
}
function reviewInit(){
 const data=JSON.parse(document.getElementById('trip-data').textContent);activeTrip=data.registry[0];tripData=data.trips.review;trip=tripData.days;localDate='2026-12-02';
 document.querySelector('main').classList.add('review-shell');document.getElementById('trip-menu').hidden=true;document.getElementById('itinerary-fallback').hidden=true;document.getElementById('reload-page').hidden=true;
 document.documentElement.lang=preferences('booking-review-language')==='zh-Hans'?'zh-Hans':'en';theme(preferences('booking-review-theme')||'light');
 document.getElementById('language').addEventListener('click',()=>{document.documentElement.lang=local('zh-Hans','en');savePreference('booking-review-language',document.documentElement.lang);reviewPaint();});
 document.getElementById('appearance').addEventListener('click',()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';savePreference('booking-review-theme',next);theme(next);});
 panel.addEventListener('click',event=>{
  if(event.target.closest('[data-review-attention]')){reviewAttentionOnly=!reviewAttentionOnly;reviewPaint();panel.querySelector('[data-review-attention]').focus();}
  if(event.target.closest('[data-review-demo]')||event.target.closest('a[href^="https:"]')){event.preventDefault();reviewDemo();}
 });
 reviewPaint();
}
