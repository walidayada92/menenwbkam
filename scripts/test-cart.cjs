const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {randomUUID}=require("node:crypto");
const url=new URL(process.env.TEST_DATABASE_URL);
assert.equal(url.hostname,"127.0.0.1");
assert.equal(url.pathname,"/egypt_cart_test");
process.env.DATABASE_URL=url.href;
const {prisma}=require("@menenwbkam/database");
const {EgyptController}=require("../apps/api/dist/egypt.controller");
const {Client}=require("pg");
async function run(){
const c=new Client({connectionString:url.href});
await c.connect();
try{
await c.query(`CREATE TYPE "UserRole" AS ENUM ('ADMIN','SELLER','SHOPPER'); CREATE TABLE "User"(id text primary key, role "UserRole" NOT NULL DEFAULT 'SELLER', "updatedAt" timestamptz DEFAULT now()); INSERT INTO "User"(id) VALUES ('a'),('b')`);
for(const migration of ["20261216000000_egypt_delivery","20261216010000_optional_catalog_prices","20261224000000_egypt_cart","20261224010000_egypt_roles","20261224020000_egypt_addresses","20261224030000_buyer_role","20261224030100_buyer_accounts","20261227000000_dispatch","20261227010000_delivery_timeline","20261230010000_egypt_weight_ordering","20261230020000_egypt_weight_steps"]){
await c.query(readFileSync("packages/database/prisma/migrations/"+migration+"/migration.sql","utf8"));
}
// Existing catalog fixture: migrate only explicit average piece weights.
await c.query(`INSERT INTO "EgyptProduct"(id,title,section,source,"soldByWeight") VALUES
 ('yellow-melon','بطيخ اصفر وزن متوسط وزن القطعه 2.5كيلو','Fruit','{}',true),
 ('cantaloupe','شهد بالوزن متوسط القطعه 750جرام','Fruit','{}',true),
 ('pack','سكر عبوة 2.5 كيلو','Food','{}',false),
 ('manual','بطيخ اصفر وزن متوسط وزن القطعه 2.5كيلو','Fruit','{}',true)`);
await c.query(`UPDATE "EgyptProduct" SET "weightStepGrams"=500 WHERE id='manual'`);
await c.query(readFileSync("packages/database/prisma/migrations/20261230030000_egypt_average_piece_weights/migration.sql","utf8"));
await c.query(readFileSync("packages/database/prisma/migrations/20261230040000_egypt_estimate_quotes/migration.sql","utf8"));
await c.query(readFileSync("packages/database/prisma/migrations/20261230080000_egypt_direct_orders/migration.sql","utf8"));
assert.deepEqual((await c.query(`SELECT id,"soldByWeight","weightStepGrams" FROM "EgyptProduct" WHERE id IN ('yellow-melon','cantaloupe','pack','manual') ORDER BY id`)).rows,[
 {id:'cantaloupe',soldByWeight:true,weightStepGrams:750},
 {id:'manual',soldByWeight:true,weightStepGrams:500},
 {id:'pack',soldByWeight:false,weightStepGrams:1000},
 {id:'yellow-melon',soldByWeight:true,weightStepGrams:2500}
]);
await c.query(`DELETE FROM "EgyptProduct" WHERE id IN ('yellow-melon','cantaloupe','pack','manual')`);
assert.equal((await c.query(`SELECT * FROM "User" WHERE role='BUYER'`)).rowCount,2);
assert.equal((await c.query(`INSERT INTO "User"(id) VALUES ('new') RETURNING role`)).rows[0].role,'BUYER');
await assert.rejects(c.query(`INSERT INTO "User"(id,role) VALUES ('bad','SELLER')`),e=>e.code==='23514');
await c.query(`INSERT INTO "EgyptProduct"(id,title,section,source) VALUES
('1','Bread','Food','{"menouf":["Aljelany"]}'),('2','Milk','Food','{"menouf":["Makany"]}'),
('3','Unknown','General','{}'),('4','Other','Food','{"menouf":["Unknown"]}')`);
const api=new EgyptController(),req={user:{sub:"a"}};
assert.deepEqual((await api.products()).map(p=>p.id),["1","2"]);
const address={customerPhone:"01000000000",location:"Test address",mapPin:"30.044400,31.235700"};
const saved=await api.saveAddress(req,address);
assert.equal((await api.saveAddress(req,address)).id,saved.id);
assert.equal((await api.addresses(req)).length,1);
const other={user:{sub:"b"}};
assert.deepEqual(await api.addresses(other),[]);
await assert.rejects(api.removeAddress(other,saved.id),e=>e.status===404);
const order={id:randomUUID(),...address,items:[{productId:"1",quantity:3},{productId:"2",quantity:1}]};
await assert.rejects(api.checkout(req,{...order,id:randomUUID(),items:[{productId:"3",quantity:1}]}),e=>e.status===404);
await Promise.all([api.checkout(req,order),api.checkout(req,order)]);
await assert.rejects(api.checkout(req,{...order,items:order.items.slice(0,1)}),e=>e.status===409);
await assert.rejects(api.checkout(req,{...order,id:randomUUID(),items:[...order.items,{productId:"missing",quantity:1}]}),e=>e.status===404);
await c.query('UPDATE "EgyptProduct" SET enabled=false');
assert.deepEqual(await api.products(),[]);
await assert.rejects(api.checkout(req,{...order,id:randomUUID()}),e=>e.status===404);
await c.query(`ALTER TABLE "User" ADD COLUMN name text, ADD COLUMN email text, ADD COLUMN "passwordHash" text;
INSERT INTO "User"(id,role,name) VALUES ('driver','DELIVERY','Ali Hassan'),('other','DELIVERY','Another Driver')`);
const driver=await api.deliveries({user:{sub:"driver",role:"DELIVERY"}});
await api.removeAddress(req,saved.id);
assert.deepEqual(await api.addresses(req),[]);
assert.equal((await api.deliveries(req))[0].mapPin,address.mapPin);
assert.equal(driver[0].mapPin,address.mapPin);
assert.equal(driver.length,1);
assert.equal(driver[0].customerPhone,order.customerPhone);
assert.equal(driver[0].location,order.location);
const trip=driver[0].trip;
const courier={user:{sub:"driver",role:"DELIVERY"}}, rival={user:{sub:"other",role:"DELIVERY"}};
await api.trip(courier,trip,{action:"accept",etaMinutes:45});
const accepted=(await api.deliveries(req))[0];
assert.equal(accepted.estimatedArrival-accepted.acceptedAt,45*60000);
assert.equal(accepted.driverName,'Ali');
assert.equal(accepted.departedAt,null);
assert.equal(accepted.gps,null);
await assert.rejects(api.trip(rival,trip,{action:"depart"}),e=>e.status===409);
assert.equal(accepted.orderMode,"DIRECT");
await assert.rejects(api.cancel(req,trip),e=>e.status===409);
await assert.rejects(api.cancel(other,trip),e=>e.status===409);
await assert.rejects(api.trip(courier,trip,{action:"complete"}),e=>e.status===409);
await assert.rejects(api.actualPrice(rival,trip,{productTotalPiasters:12000,deliveryFeePiasters:2000}),e=>e.status===409);
await assert.rejects(api.availability(courier,trip,"1",{status:"SUBSTITUTED",substituteTitle:"Alternative bread"}),e=>e.status===400);
await api.trip(courier,trip,{action:"shop"});
assert.ok((await api.deliveries(req))[0].shoppingAt);
await api.availability(courier,trip,"2",{status:"OMITTED"});
assert.equal((await api.deliveries(req))[0].lines.find(l=>l.productId==="2").availabilityStatus,"OMITTED");
await assert.rejects(api.uploadReceipt(rival,trip,{image:"/9j/2Q=="}),e=>e.status===409);
const receipt=await api.uploadReceipt(courier,trip,{image:"/9j/2Q=="});
assert.deepEqual((await api.deliveries(req))[0].receiptIds,[receipt.id]);
await assert.rejects(api.receipt({user:{sub:"b",role:"BUYER"}},trip,receipt.id),e=>e.status===404);
await api.actualPrice(courier,trip,{productTotalPiasters:11000,deliveryFeePiasters:2000});
await api.trip(courier,trip,{action:"depart"});
const departed=(await api.deliveries(req))[0];
assert.ok(departed.departedAt);

await assert.rejects(api.trip(rival,trip,{action:"accept"}),e=>e.status===409);
await assert.rejects(api.trip(rival,trip,{action:"share",pin:"30,31"}),e=>e.status===409);
assert.deepEqual(await api.deliveries(rival),[]);
await api.trip(courier,trip,{action:"share",pin:"30,31"});
assert.equal((await api.deliveries(req))[0].gps,"30,31");
assert.ok((await api.deliveries(req))[0].seenAt);
await c.query(`UPDATE "Dispatch" SET "seenAt"=now()-interval '2 minutes'`);
assert.equal((await api.deliveries(req))[0].gps,null);
await api.trip(courier,trip,{action:"stop"});
await assert.rejects(api.trip(courier,trip,{action:"estimate",etaMinutes:10}),e=>e.status===409);
await api.trip(courier,trip,{action:"complete"});
await assert.rejects(api.trip(courier,trip,{action:"share",pin:"30,31"}),e=>e.status===409);
const delivered=(await api.deliveries(req))[0];
assert.ok(delivered.completedAt);
assert.deepEqual(delivered.departedAt,departed.departedAt);
assert.deepEqual(delivered.estimatedArrival,accepted.estimatedArrival);
await c.query(`UPDATE "Dispatch" SET "estimatedArrival"=NULL,"acceptedAt"=NULL,"completedAt"=NULL,"orderMode"='LEGACY'`);
await assert.rejects(api.trip(rival,trip,{action:"estimate",etaMinutes:10}),e=>e.status===409);
await api.trip(courier,trip,{action:"estimate",etaMinutes:10});
const legacy=(await api.deliveries(req))[0];
assert.ok(legacy.estimatedArrival);
assert.equal(legacy.acceptedAt,null);
await api.trip(courier,trip,{action:"complete"});
const accounts=await api.drivers();
assert.equal(accounts.find(d=>d.id==="driver").completed,1);
assert.equal(accounts.find(d=>d.id==="other").total,0);
const {AuthService}=require("../apps/api/dist/auth/auth.service");
const auth=new AuthService({});
await auth.resetDriver("driver","new-password");
await assert.rejects(auth.resetDriver("a","not-allowed"),e=>e.status===409);
assert.equal((await c.query(`SELECT "sessionVersion" FROM "User" WHERE id='driver'`)).rows[0].sessionVersion,1);
console.log("Driver isolation, tracking expiry, completion, summary and password reset passed");
const list=await api.deliveries(req);
assert.equal(list.length,1);
assert.deepEqual(list[0].lines.map(l=>({title:l.title,quantity:l.quantity})),[{title:"Bread",quantity:3},{title:"Milk",quantity:1}]);
assert.deepEqual(await api.deliveries({user:{sub:"b"}}),[]);
assert.equal(list[0].actualProductsPiasters,11000);
assert.equal(list[0].actualDeliveryPiasters,2000);
assert.ok(list[0].actualPriceAt);
assert.ok(list[0].lines.every(line=>line.estimatedPiasters==null));
await c.query(`UPDATE "EgyptProduct" SET title='خبز',source='{"name":"Bread","altname":"Bread","importAltname":""}' WHERE id='1'`);
const history=await api.deliveries(req);
assert.equal(history[0].lines.find(line=>line.quantity===3).title,"خبز");
assert.equal((await c.query(`SELECT title FROM "EgyptDelivery" WHERE "productId"='1'`)).rows[0].title,"Bread");
console.log("Cart transaction, retries, rollback, quantities, buyer isolation and price checks passed");
await c.query(`UPDATE "EgyptProduct" SET enabled=true WHERE id='2';
INSERT INTO "EgyptProduct"(id,title,section,source,"soldByWeight","weightStepGrams") VALUES ('weight','Apples','Food','{"menouf":["Aljelany"]}',true,250)`);
assert.equal((await api.products()).find(p=>p.id==="weight").soldByWeight,true);
assert.equal((await api.products()).find(p=>p.id==="weight").weightStepGrams,250);
const suggested = await c.query(`SELECT egypt_suggest_weight_step('جبنه رومى','') AS cheese, egypt_suggest_weight_step('بصل طازج ابيض','') AS onion, egypt_suggest_weight_step('فلفل اسمر ناعم','') AS spice, egypt_suggest_weight_step('لحم بلدى','') AS meat, egypt_suggest_weight_step('بصل ناعم','') AS onionPowder`);
assert.deepEqual(suggested.rows[0],{cheese:125,onion:1000,spice:50,meat:500,onionpowder:50}); // ordinary portions remain unchanged
const pieceDefaults = await c.query(`SELECT egypt_suggest_weight_step('بطيخ اصفر وزن متوسط وزن القطعة ٢٫٥ كيلو','') AS melon, egypt_suggest_weight_step('شهد بالوزن متوسط القطعه 750جرام','') AS cantaloupe`);
assert.deepEqual(pieceDefaults.rows[0], {melon:2500,cantaloupe:750});
await c.query(`INSERT INTO "EgyptProduct"(id,title,section,source,"soldByWeight","weightStepGrams") VALUES ('melon','Yellow melon','Fruit','{"menouf":["Aljelany"]}',true,2500)`);
assert.equal((await api.products()).find(p=>p.id==="melon").weightStepGrams,2500);
await assert.rejects(api.checkout(req,{...order,id:randomUUID(),items:[{productId:"melon",quantity:1,weightGrams:1000}]}),e=>e.status===409);
const melonOrder={...order,id:randomUUID(),items:[{productId:"melon",quantity:1,weightGrams:5000}]};
await api.checkout(req,melonOrder);
assert.deepEqual((await api.deliveries(req)).find(o=>o.id===melonOrder.id).lines,[{title:"Yellow melon",quantity:1,weightGrams:5000,productId:"melon",availabilityStatus:"REQUESTED"}]);
const weighed={...order,id:randomUUID(),items:[{productId:"weight",quantity:1,weightGrams:750},{productId:"2",quantity:2}]};
for(const items of [[{productId:"weight",quantity:1}],[{productId:"weight",quantity:2,weightGrams:500}],[{productId:"weight",quantity:1,weightGrams:50001}],[{productId:"weight",quantity:1,weightGrams:125}],[{productId:"2",quantity:1,weightGrams:500}]]){
  await assert.rejects(api.checkout(req,{...weighed,id:randomUUID(),items}),e=>e.status===409);
}
await api.checkout(req,weighed);
await api.checkout(req,weighed);
await assert.rejects(api.checkout(req,{...weighed,items:[{...weighed.items[0],weightGrams:500},weighed.items[1]]}),e=>e.status===409);
assert.deepEqual((await api.deliveries(req)).find(o=>o.id===weighed.id).lines,[{title:"Apples",quantity:1,weightGrams:750,productId:"weight",availabilityStatus:"REQUESTED"},{title:"Milk",quantity:2,productId:"2",availabilityStatus:"REQUESTED"}]);
assert.deepEqual((await api.deliveries({user:{sub:"driver",role:"DELIVERY"}})).find(o=>o.id===weighed.id).lines[0],{title:"Apples",quantity:1,weightGrams:750,productId:"weight",availabilityStatus:"REQUESTED"});
await c.query(`UPDATE "EgyptProduct" SET "weightStepGrams"=1000, "soldByWeight"=false WHERE id='weight'`);
await api.checkout(req,weighed);
assert.equal((await api.deliveries(req)).find(o=>o.id===weighed.id).lines[0].weightGrams,750);
const {EgyptAdminController}=require("../apps/api/dist/egypt-admin.controller");
const admin=new EgyptAdminController();
await admin.saleMode("weight",{soldByWeight:true,weightStepGrams:250});
await admin.price("weight",{pricePiasters:8000,priceFrom:false});
await admin.price("2",{pricePiasters:1000,priceFrom:true});
const priced={...weighed,id:randomUUID()};
await api.checkout(req,priced);
const pricedHistory=()=>api.deliveries(req).then(orders=>orders.find(o=>o.id===priced.id));
assert.deepEqual((await pricedHistory()).lines,[{title:"Apples",quantity:1,weightGrams:750,estimatedPiasters:6000,productId:"weight",availabilityStatus:"REQUESTED"},{title:"Milk",quantity:2,estimatedPiasters:2000,estimateFrom:true,productId:"2",availabilityStatus:"REQUESTED"}]);
await admin.price("weight",{pricePiasters:10000,priceFrom:false});
assert.equal((await pricedHistory()).lines[0].estimatedPiasters,6000);
await admin.saleMode("weight",{soldByWeight:false});
assert.equal((await api.products()).find(p=>p.id==="weight").pricePiasters,null);
const cancelledOrder={...order,id:randomUUID(),items:[{productId:"2",quantity:1}]};
await api.checkout(req,cancelledOrder);
const cancelledTrip=(await api.deliveries(req)).find(o=>o.id===cancelledOrder.id).trip;
await api.cancel(req,cancelledTrip);
await assert.rejects(api.trip(courier,cancelledTrip,{action:"accept"}),e=>e.status===409);
assert.ok((await api.deliveries(req)).find(o=>o.id===cancelledOrder.id).cancelledAt);
assert.ok(!(await api.deliveries(courier)).some(o=>o.id===cancelledOrder.id));
const similarOrder={...cancelledOrder,id:randomUUID(),substitutionPolicy:"SIMILAR"};
await api.checkout(req,similarOrder);
const similarTrip=(await api.deliveries(req)).find(o=>o.id===similarOrder.id).trip;
await api.trip(courier,similarTrip,{action:"accept"});
await api.availability(courier,similarTrip,"2",{status:"SUBSTITUTED",substituteTitle:"Other milk"});
assert.equal((await api.deliveries(req)).find(o=>o.id===similarOrder.id).lines[0].substituteTitle,"Other milk");
await api.updateSettings({acceptingOrders:false,areaAr:"منوف",areaEn:"Menouf",hoursAr:"",hoursEn:"",supportPhone:""});
await assert.rejects(api.checkout(req,{...cancelledOrder,id:randomUUID()}),e=>e.status===409);
assert.ok((await api.notifications({...req,user:{sub:"a",role:"BUYER"}})).some(e=>e.kind==="CANCELLED"));
console.log("Direct order, cancellations, receipts, actual prices, substitutions, settings and notifications assertions passed");
}finally{await c.end();await prisma.$disconnect()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
