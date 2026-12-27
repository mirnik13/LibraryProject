const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseIds,validateUpload}=require('../utils/bookStorage');
test('invalid classifier JSON rejected before writes',()=>{assert.throws(()=>parseIds('not-json','authors'));assert.throws(()=>parseIds('[1,-2]','authors'));assert.deepEqual(parseIds('[1,1,2]','authors'),[1,2]);});
test('active HTML cannot be uploaded as a book',()=>{const data=Buffer.from('<html>bad</html>');assert.throws(()=>validateUpload({name:'payload.html',size:data.length,data}));assert.throws(()=>validateUpload({name:'payload.pdf',size:data.length,data}));});
test('valid PDF header accepted',()=>{const data=Buffer.from('%PDF-1.7 test');assert.equal(validateUpload({name:'sample.pdf',size:data.length,data}),'.pdf');});
