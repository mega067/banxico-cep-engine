# 🏦 Banxico CEP Engine (`banxico-cep-engine`)

Motor independiente, gratuito y sin intermediarios para validar transferencias **SPEI** directamente contra el **CEP de Banxico** en Node.js.

---

## ✨ Características
- **Cero costos por transacción / sin SaaS externos:** Consulta directa a Banxico CEP mediante `cep-banxico`.
- **Resolución inteligente de fechas:** Prueba automáticamente la fecha actual y el día anterior en zona horaria `America/Mexico_City` (evita fallos en transferencias nocturnas o cerca de medianoche).
- **Soporte Mercado Pago (`90722`):** Normaliza y prueba automáticamente variantes con y sin prefijo `CPO`.
- **Soporte `CepNotAvailableError` (`cepPending: true`):** Cuando Banxico confirma que la transferencia existe con esa clave, cuenta y monto exacto pero el banco emisor (ej. Spin by OXXO) aún no genera el XML, la devuelve como válida (`valido: true, cepPending: true`).
- **Catálogo extendido:** Incluye bancos modernos (`40638` NU MEXICO, `40170` REVOLUT BANK, `90646` STP, `90728` SPIN BY OXXO, `90722` MERCADO PAGO W, `90714` KLAR, etc.).
- **Guardia Anti-Duplicados:** Incluye `createJsonDuplicateGuard(filePath)` listo para usar (o puedes usar SQLite `UNIQUE(trackingNumber)`).

---

## 🚀 Instalación y Uso

```bash
npm install
npm test
```

### Ejemplo Básico
```javascript
const { validarPagoInteligente } = require('./src');

(async () => {
  const res = await validarPagoInteligente(
    'NU3B4MSTC6SL9AVPU0GC8SVTB0MB', // Clave de rastreo
    '40638',                        // Banco emisor (Nu)
    '40170',                        // Banco receptor (Revolut Bank)
    '170180017515512606',           // CLABE destino (18 dígitos)
    100.00                          // Monto exacto MXN
  );

  if (res.valido) {
    console.log('Pago verificado:', res);
  } else {
    console.log('Transferencia no encontrada en Banxico CEP');
  }
})();
```

---

## 📚 API Exportada

- `validarPagoInteligente(claveRastreo, emisorBankCode, receptorBankCode, receptorAccount, montoPesos)`
  - Retorna `{ valido: true, cepPending, montoValidado, fecha, nombreEmisor, rfcEmisor, concepto, claveRastreoNormalizada }` o `{ valido: false }`.
- `validarPagoBanxico(dateStr, claveRastreo, emisorBankCode, receptorBankCode, receptorAccount, montoPesos)`
  - Consulta puntual para una fecha `DD-MM-YYYY`.
- `getBanksList()`
  - Lista ordenada `{ code, name }` de todos los bancos SPEI registrados.
- `ensureBankRegistered(code, label)`
  - Registra dinámicamente un código Banxico nuevo en tiempo de ejecución.
- `createJsonDuplicateGuard(filePath)`
  - Devuelve `{ has(key), markUsed(key) }` para bloquear claves de rastreo repetidas.

---

## 🔢 Códigos Banxico Comunes
| Banco | Código |
|---|---|
| BBVA | `40012` |
| Banamex | `40002` |
| Santander | `40014` |
| Banorte | `40072` |
| HSBC | `40021` |
| Scotiabank | `40044` |
| Banco Azteca | `40127` |
| NU MEXICO | `40638` |
| Revolut Bank | `40170` |
| STP | `90646` |
| Mercado Pago W | `90722` |
| Spin by OXXO | `90728` |
