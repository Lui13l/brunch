const test = require("node:test");
const assert = require("node:assert/strict");
const dns = require("node:dns");
const { asegurarDnsAtlas } = require("../src/config/dnsAtlas");

const URI = "mongodb+srv://usuario:clave@cluster0.ejemplo.mongodb.net/base?retryWrites=true";

// Se guardan y restauran los originales para no contaminar otras pruebas.
const originales = {
    srv: dns.promises.resolveSrv,
    txt: dns.promises.resolveTxt,
    servidores: dns.getServers(),
};

test.afterEach(() => {
    dns.promises.resolveSrv = originales.srv;
    dns.promises.resolveTxt = originales.txt;
    dns.setServers(originales.servidores);
});

test("una URI que no es srv devuelve false sin consultar el DNS", async () => {
    let consultas = 0;
    dns.promises.resolveSrv = async () => { consultas++; return []; };
    dns.promises.resolveTxt = async () => { consultas++; return []; };

    assert.equal(await asegurarDnsAtlas("mongodb://localhost:27017/x"), false);
    assert.equal(consultas, 0);
});

test("si el DNS responde, no cambia los servidores", async () => {
    dns.promises.resolveSrv = async () => [{ name: "h", port: 27017, priority: 0, weight: 0 }];
    dns.promises.resolveTxt = async () => [["authSource=admin"]];

    assert.equal(await asegurarDnsAtlas(URI), false);
    assert.deepEqual(dns.getServers(), originales.servidores);
});

test("si el DNS da ETIMEOUT, cambia a DNS públicos", async () => {
    dns.promises.resolveSrv = async () => [{ name: "h", port: 27017, priority: 0, weight: 0 }];
    dns.promises.resolveTxt = async () => {
        throw Object.assign(new Error("queryTxt ETIMEOUT"), { code: "ETIMEOUT" });
    };

    assert.equal(await asegurarDnsAtlas(URI), true);
    assert.equal(dns.getServers()[0], "8.8.8.8");
});
