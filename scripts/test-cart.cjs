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
await c.query('CREATE TABLE "User"(id text primary key)');
for(const migration of ["20261216000000_egypt_delivery","20261216010000_optional_catalog_prices","20261224000000_egypt_cart"]){
await c.query(readFileSync("packages/database/prisma/migrations/"+migration+"/migration.sql","utf8"));
}
await c.query(`INSERT INTO "User" VALUES ('a'),('b');
INSERT INTO "EgyptProduct"(id,title,section,source) VALUES ('1','Bread','Food','{}'),('2','Milk','Food','{}')`);
const api=new EgyptController(),req={user:{sub:"a"}};
const order={id:randomUUID(),items:[{productId:"1",quantity:3},{productId:"2",quantity:1}]};
await Promise.all([api.checkout(req,order),api.checkout(req,order)]);
await assert.rejects(api.checkout(req,{...order,items:order.items.slice(0,1)}),e=>e.status===409);
await assert.rejects(api.checkout(req,{id:randomUUID(),items:[...order.items,{productId:"missing",quantity:1}]}),e=>e.status===404);
const list=await api.deliveries(req);
assert.equal(list.length,1);
assert.deepEqual(list[0].lines,[{title:"Bread",quantity:3},{title:"Milk",quantity:1}]);
assert.deepEqual(await api.deliveries({user:{sub:"b"}}),[]);
assert(!JSON.stringify(list).includes("price"));
await c.query(`UPDATE "EgyptProduct" SET title='خبز',source='{"name":"Bread","altname":"Bread","importAltname":""}' WHERE id='1'`);
const history=await api.deliveries(req);
assert.deepEqual(history[0].lines.find(line=>line.quantity===3),{title:"خبز",alternate:"Bread",quantity:3});
assert.equal((await c.query(`SELECT title FROM "EgyptDelivery" WHERE "productId"='1'`)).rows[0].title,"Bread");
console.log("Cart transaction, retries, rollback, quantities, seller isolation and price checks passed");
}finally{await c.end();await prisma.$disconnect()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
