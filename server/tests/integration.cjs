const fs = require('fs');
const path = require('path');
const base = process.env.TEST_API_URL || 'http://127.0.0.1:15000';
if (!process.env.TEST_DATABASE_URL || !/test|verify/.test(new URL(process.env.TEST_DATABASE_URL).pathname)) throw new Error('TEST_DATABASE_URL должен указывать отдельную тестовую базу');
process.env.DATABASE_URL=process.env.TEST_DATABASE_URL;
const prisma = require('../db');
const results = [];
async function req(method, url, body, cookie) {
  const headers = { Origin: process.env.PUBLIC_URL || new URL(base).origin, ...(cookie ? { Cookie: cookie } : {}) };
  if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
  const r = await fetch(base + url, { method, headers, body });
  const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data };
}
function check(name, r, expected) {
  const ok = expected.includes(r.status);
  results.push({ name, status: r.status, expected, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${r.status}`);
  return r.data;
}
const { randomBytes } = require('node:crypto');
const signature = require('cookie-signature');
async function createFixture(email, role = 'USER') {
  const user = await prisma.users.create({ data: { EMAIL: email, GOOGLE_ID: 'test-' + randomBytes(16).toString('hex'), USER_NAME: 'Audit fixture', ACCESS_LEVEL: role } });
  const sid = randomBytes(24).toString('base64url');
  const expires = new Date(Date.now() + 3600000);
  await prisma.auth_sessions.create({ data: { ID: sid, USER_ID: user.ID, EXPIRES_AT: expires, DATA: { userId: user.ID, cookie: { expires: expires.toISOString(), originalMaxAge: 3600000, httpOnly: true, path: '/', sameSite: 'lax' } } } });
  return { id: user.ID, cookie: 'bookhub_session=' + encodeURIComponent('s:' + signature.sign(sid, process.env.SESSION_SECRET)), sessionId: sid };
}
(async () => {
 const prefix = 'audit' + Date.now();
 const user = await createFixture(prefix+'user@example.test');
 const admin = await createFixture(prefix+'owner@example.test','ADMIN');
 check('Legacy password registration removed', await req('POST','/api/users/registration',{email:'old@example.test',password:'unused'}),[404]);
 check('Legacy password login removed', await req('POST','/api/users/login',{email:'old@example.test',password:'unused'}),[404]);
 check('Google configuration',await req('GET','/api/users/google/config'),[200]);
 check('Session restored',await req('GET','/api/users/auth',null,user.cookie),[200]);
 const expired = await createFixture(prefix+'expired@example.test');
 await prisma.auth_sessions.update({where:{ID:expired.sessionId},data:{EXPIRES_AT:new Date(0)}});
 check('Expired session rejected',await req('GET','/api/users/auth',null,expired.cookie),[401]);
 check('Guest catalogue',await req('GET','/api/books'),[200]);
 check('Guest denied users',await req('GET','/api/users'),[401]);
 check('USER denied users',await req('GET','/api/users',null,user.cookie),[403]);
 check('ADMIN list users',await req('GET','/api/users',null,admin.cookie),[200]);
 const ids = {};
 for (const resource of ['authors','genres','tags']) {
   ids[resource] = check(`Create ${resource}`,await req('POST','/api/'+resource,{name:prefix+resource},admin.cookie),[200]).ID;
   check(`Duplicate ${resource}`,await req('POST','/api/'+resource,{name:prefix+resource},admin.cookie),[400]);
   check(`Update ${resource}`,await req('PUT',`/api/${resource}/${ids[resource]}`,{name:prefix+resource+' update'},admin.cookie),[200]);
 }
 const bookForm = (name, filename, content) => {
  const fd = new FormData(); fd.set('name',name); fd.set('description','Audit test book');
  fd.set('authors',JSON.stringify([ids.authors]));fd.set('genres',JSON.stringify([ids.genres]));fd.set('tags',JSON.stringify([ids.tags]));
  if (filename) fd.set('bookFile',new Blob([content]),filename);
  return fd;
 };
 const fb2 = '<?xml version="1.0" encoding="UTF-8"?><FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"><description><title-info><book-title>Audit</book-title></title-info></description><body><section><title><p>Audit chapter</p></title>'+('<p>Тестовая страница курсового проекта. Проверка чтения и сохранения позиции.</p>'.repeat(250))+'</section></body></FictionBook>';
 const book = check('Create FB2 book',await req('POST','/api/books',bookForm(prefix+' FB2','audit.fb2',fb2),admin.cookie),[200]);
 check('Duplicate book title',await req('POST','/api/books',bookForm(prefix+' FB2'),admin.cookie),[400]);
 check('Guest book detail',await req('GET',`/api/books/${book.ID}`),[200]);
 check('Guest denied reading',await req('GET',`/api/books/${book.ID}/read`),[401]);
 check('USER read FB2',await req('GET',`/api/books/${book.ID}/read`,null,user.cookie),[200]);
 check('USER download FB2',await req('GET',`/api/books/${book.ID}/download`,null,user.cookie),[200]);
 check('Direct static FB2 denied',await req('GET','/'+book.BOOK_FILE),[404]);
 check('Update book',await req('PUT',`/api/books/${book.ID}`,{name:prefix+' FB2 updated'},admin.cookie),[200]);
 check('USER denied create book',await req('POST','/api/books',{name:'forbidden'},user.cookie),[403]);
 for (const status of ['READING','PLANNED','COMPLETED']) check('Bookmark '+status,await req('POST','/api/bookmarks',{bookId:book.ID,status},user.cookie),[200]);
 check('Invalid bookmark status rejected',await req('POST','/api/bookmarks',{bookId:book.ID,status:'INVALID'},user.cookie),[400]);
 check('Save progress',await req('PATCH','/api/bookmarks/progress',{bookId:book.ID,marks:JSON.stringify({t:'fb2',page:2})},user.cookie),[200]);
 check('Get progress',await req('GET',`/api/bookmarks/book/${book.ID}`,null,user.cookie),[200]);
 check('Get personal lists',await req('GET','/api/bookmarks',null,user.cookie),[200]);
 const feedback = check('Publish valid review',await req('POST','/api/feedback',{bookId:book.ID,text:'Audit review',rating:5},user.cookie),[200]);
 const invalid = await req('POST','/api/feedback',{bookId:book.ID,text:'Audit invalid rating',rating:100},user.cookie);
 check('Reject rating 100',invalid,[400]);
 if (invalid.data.ID) await req('DELETE','/api/feedback/'+invalid.data.ID,null,admin.cookie);
 const blank = await req('POST','/api/feedback',{bookId:book.ID,text:'',rating:5},user.cookie);
 check('Reject empty review',blank,[400]);
 if (blank.data.ID) await req('DELETE','/api/feedback/'+blank.data.ID,null,admin.cookie);
 check('Guest view reviews',await req('GET',`/api/feedback/book/${book.ID}`),[200]);
 check('ADMIN moderation',await req('GET','/api/feedback/admin/all',null,admin.cookie),[200]);
 check('USER denied moderation',await req('DELETE','/api/feedback/'+feedback.ID,null,user.cookie),[403]);
 check('ADMIN delete review',await req('DELETE','/api/feedback/'+feedback.ID,null,admin.cookie),[200]);
 check('Update profile',await req('PATCH','/api/users/profile',{userName:'Audit renamed'},user.cookie),[200]);
 check('Google email cannot be changed in profile',await req('PATCH','/api/users/profile',{email:'new@example.test'},user.cookie),[400]);
 check('Password cannot be added',await req('PATCH','/api/users/profile',{password:'unused'},user.cookie),[400]);
 const blocked = await fetch(base+'/api/bookmarks',{method:'POST',headers:{Cookie:user.cookie,Origin:'https://other.invalid','Content-Type':'application/json'},body:JSON.stringify({bookId:book.ID,status:'PLANNED'})});
 check('Cross-origin mutation rejected',{status:blocked.status},[403]);

 const victim=await createFixture(prefix+'victim@example.test');
 check('Delete user',await req('DELETE','/api/users/'+victim.id,null,admin.cookie),[200]);
 check('Deleted user session denied',await req('GET',`/api/books/${book.ID}/read`,null,victim.cookie),[401,403]);
 const unsupported=await req('POST','/api/books',bookForm(prefix+' HTML','audit.html','<html><body>audit</body></html>'),admin.cookie);
 check('Reject unsupported book format HTML',unsupported,[400]);
 if(unsupported.data.BOOK_FILE) check('Uploaded HTML publicly reachable',await req('GET','/'+unsupported.data.BOOK_FILE),[404]);
 const badCreate=await req('POST','/api/books',{name:prefix+' broken',authors:'not-json'},admin.cookie);
 check('Invalid authors rejected',badCreate,[400]);
 const all=await req('GET','/api/books?limit=1000');
 results.push({name:'Failed creation leaves no book',ok:!all.data.some(b=>b.BOOK_NAME===prefix+' broken')});
 check('ADMIN analytics',await req('GET','/api/admin/stats',null,admin.cookie),[200]);
 check('Missing book detail',await req('GET','/api/books/999999'),[404]);
 check('Invalid pagination',await req('GET','/api/books?limit=abc&page=abc'),[400]);
 check('Logout',await req('POST','/api/users/logout',null,user.cookie),[200]);
 check('Logged out session rejected',await req('GET','/api/users/auth',null,user.cookie),[401]);
 fs.writeFileSync(path.join(__dirname,'integration-results.json'),JSON.stringify(results,null,2));

 console.log('RESULTS',results.length,'failures',results.filter(x=>!x.ok).length);
 if(results.some(x=>!x.ok)) process.exitCode=1;
 await prisma.$disconnect();
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>prisma.$disconnect());
