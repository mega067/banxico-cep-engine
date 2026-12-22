<div align="center">
  <img src="./assets/logo.svg" alt="Banxico CEP Engine Logo" width="130" />
  <h1>🏦 Banxico CEP Engine</h1>
  <p><strong>Motor independiente, gratuito y sin intermediarios para validar transferencias SPEI directamente contra Banxico CEP en Node.js.</strong></p>

  <p>
    <a href="https://github.com/mega067/banxico-cep-engine/stargazers">
      <img src="https://img.shields.io/github/stars/mega067/banxico-cep-engine?style=for-the-badge&color=10b981" alt="GitHub Stars" />
    </a>
    <a href="https://github.com/mega067/banxico-cep-engine/releases">
      <img src="https://img.shields.io/github/v/release/mega067/banxico-cep-engine?style=for-the-badge&color=38bdf8" alt="Latest Release" />
    </a>
    <a href="https://github.com/mega067/banxico-cep-engine/blob/main/package.json">
      <img src="https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js 18+" />
    </a>
    <a href="https://github.com/mega067/banxico-cep-engine/blob/main/package.json">
      <img src="https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge" alt="MIT License" />
    </a>
  </p>
</div>

---

## ⚙️ Cómo Funciona

```mermaid
flowchart TD
  A["Cliente envía Clave de Rastreo, Banco Emisor y Monto"] --> B["createJsonDuplicateGuard: ¿Clave ya usada?"]
  B -->|"Sí"| X["Rechazar (Evita doble acreditación)"]
  B -->|"No"| C["buildTrackingCandidates: Limpia espacios/CPO duplicado"]
  C --> D["Prueba fecha HOY y AYER (America/Mexico_City)"]
  D --> E["ensureBankRegistered + Transferencia.validar (Banxico CEP)"]
  E -->|"Confirmado con XML"| F["valido: true, cepPending: false"]
  E -->|"CepNotAvailableError (Transferencia encontrada)"| G["valido: true, cepPending: true"]
  E -->|"No encontrado"| H["valido: false"]
  F & G --> I["markUsed(clave) + Acreditar saldo"]
```

---

## ✨ Características
- **Cero costos por transacción:** Consulta directa a Banxico CEP sin SaaS ni comisiones por operación.
- **Fechas en hora de México (`America/Mexico_City`):** Prueba automáticamente hoy y ayer para transferencias nocturnas.
- **Soporte Mercado Pago (`90722`):** Genera y prueba variantes con y sin prefijo `CPO`.
- **Manejo de `CepNotAvailableError` (`cepPending: true`):** Cuando Banxico confirma la existencia exacta de la transferencia pero el banco emisor aún no libera el XML (común en Spin by OXXO), la marca como válida sin falsos rechazos.
- **Catálogo extendido de 98+ bancos:** Incluye Nu, Revolut Bank, STP, Spin by OXXO, Mercado Pago, Klar, Stori, Ualá, Albo, etc.

---

## 🚀 Instalación y Uso

```bash
git clone https://github.com/mega067/banxico-cep-engine.git
cd banxico-cep-engine
npm install
npm test
```

### Ejemplo Rápido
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

## ➕ Cómo Agregar Más Códigos de Bancos

### Opción 1: Permanente en el catálogo (`src/banksCatalog.js`)
Abre [`src/banksCatalog.js`](./src/banksCatalog.js) y agrega la clave de 5 dígitos de Banxico dentro de `EXTRA_BANKS`:
```javascript
const EXTRA_BANKS = {
  '40638': 'NU MEXICO',
  '40170': 'REVOLUT BANK',
  // Agrega aquí tu nuevo banco:
  '40999': 'MI NUEVO BANCO'
};
```

### Opción 2: En tiempo de ejecución (`ensureBankRegistered`)
```javascript
const { ensureBankRegistered } = require('./src');

ensureBankRegistered('40999', 'MI NUEVO BANCO');
```

---

## 🔢 Códigos Banxico Comunes
| Banco | Código | Banco | Código |
|---|---|---|---|
| BBVA | `40012` | NU MEXICO | `40638` |
| Banamex | `40002` | Revolut Bank | `40170` |
| Santander | `40014` | STP | `90646` |
| Banorte | `40072` | Mercado Pago W | `90722` |
| HSBC | `40021` | Spin by OXXO | `90728` |
| Scotiabank | `40044` | Klar | `90714` |
| Banco Azteca | `40127` | Stori | `90730` |

---

## 📄 Licencia
MIT — Libre para usar en tus proyectos personales o comerciales.
