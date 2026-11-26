const dns = require("node:dns");

const ESPERA_MS = 4000;
const DNS_PUBLICOS = ["8.8.8.8", "1.1.1.1"];

// resolveTxt no acepta timeout, así que se corta con una carrera contra un temporizador.
const conLimite = (promesa) => {
    let temporizador;
    const limite = new Promise((_, rechazar) => {
        temporizador = setTimeout(() => rechazar(new Error("ETIMEOUT")), ESPERA_MS);
    });
    return Promise.race([promesa, limite]).finally(() => clearTimeout(temporizador));
};

// En algunas redes el DNS del router responde la consulta SRV de `mongodb+srv://`
// pero no la TXT (queryTxt ETIMEOUT) o falla con ESERVFAIL. El driver de MongoDB
// resuelve ambas con el módulo `dns` de Node, así que basta cambiar sus servidores
// antes de conectar. Nunca lanza: si el DNS público tampoco sirve, el error real
// lo reporta la conexión. Devuelve true si cambió los servidores.
const asegurarDnsAtlas = async (uri) => {
    if (typeof uri !== "string" || !uri.startsWith("mongodb+srv://")) return false;

    const resto = uri.slice("mongodb+srv://".length);
    // La contraseña puede traer "@" codificado, pero nunca "/" ni "?" sin codificar.
    const autoridad = resto.split(/[/?]/)[0];
    const host = autoridad.slice(autoridad.lastIndexOf("@") + 1);
    if (!host) return false;

    try {
        await Promise.all([
            conLimite(dns.promises.resolveSrv(`_mongodb._tcp.${host}`)),
            conLimite(dns.promises.resolveTxt(host)),
        ]);
        return false;
    } catch {
        try {
            // Los públicos van primero: los del sistema siguen de respaldo.
            dns.setServers([...DNS_PUBLICOS, ...dns.getServers()]);
        } catch {
            return false;
        }
        console.warn("El DNS de esta red no respondió para Atlas; se usarán DNS públicos (8.8.8.8 y 1.1.1.1).");
        return true;
    }
};

module.exports = { asegurarDnsAtlas };
