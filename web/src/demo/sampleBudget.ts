// Presupuesto de ejemplo de la reforma P1 (Ponzano 42). Suma exactamente el contrato: 82.450,00 € sin IVA.
// Lo usan los datos de la demo y el botón «Probar con un BC3 de ejemplo».
import type { BudgetTree } from '../lib/bc3'

export const SAMPLE_TREE: BudgetTree = [
 {
  "code": "01",
  "title": "Demoliciones y desescombro",
  "items": [
   {
    "code": "01.01",
    "unit": "m2",
    "short_description": "Demolición de tabiquería de ladrillo hueco",
    "quantity": 85,
    "unit_price": 14.2
   },
   {
    "code": "01.02",
    "unit": "m2",
    "short_description": "Levantado de pavimento cerámico y recrecido",
    "quantity": 92,
    "unit_price": 9.8
   },
   {
    "code": "01.03",
    "unit": "m2",
    "short_description": "Picado de alicatado en paramentos verticales",
    "quantity": 110,
    "unit_price": 8.5
   },
   {
    "code": "01.04",
    "unit": "ud",
    "short_description": "Desmontaje de aparatos sanitarios",
    "quantity": 7,
    "unit_price": 38.0
   },
   {
    "code": "01.05",
    "unit": "ud",
    "short_description": "Contenedor de residuos de 8 m3, carga y transporte",
    "quantity": 6,
    "unit_price": 245.0
   }
  ],
  "chapters": []
 },
 {
  "code": "02",
  "title": "Albañilería y tabiquería",
  "items": [
   {
    "code": "02.01",
    "unit": "m2",
    "short_description": "Recrecido de mortero autonivelante e=4 cm",
    "quantity": 92,
    "unit_price": 14.9
   }
  ],
  "chapters": [
   {
    "code": "0201",
    "title": "Tabiquería",
    "items": [
     {
      "code": "02.02",
      "unit": "m2",
      "short_description": "Tabique de placa de yeso laminado 15+70+15 con lana mineral",
      "quantity": 140,
      "unit_price": 34.6
     },
     {
      "code": "02.03",
      "unit": "m2",
      "short_description": "Trasdosado autoportante de placa de yeso laminado",
      "quantity": 65,
      "unit_price": 24.8
     }
    ],
    "chapters": []
   },
   {
    "code": "0202",
    "title": "Falsos techos",
    "items": [
     {
      "code": "02.04",
      "unit": "m2",
      "short_description": "Falso techo continuo de placa de yeso laminado",
      "quantity": 88,
      "unit_price": 26.5
     },
     {
      "code": "02.05",
      "unit": "m2",
      "short_description": "Falso techo registrable en baños",
      "quantity": 12,
      "unit_price": 31.0
     }
    ],
    "chapters": []
   }
  ]
 },
 {
  "code": "03",
  "title": "Fontanería y saneamiento",
  "items": [
   {
    "code": "03.01",
    "unit": "ud",
    "short_description": "Instalación de fontanería de baño completo",
    "quantity": 2,
    "unit_price": 1450.0
   },
   {
    "code": "03.02",
    "unit": "ud",
    "short_description": "Instalación de fontanería de cocina",
    "quantity": 1,
    "unit_price": 780.0
   },
   {
    "code": "03.03",
    "unit": "m",
    "short_description": "Red de saneamiento en PVC hasta bajante",
    "quantity": 28,
    "unit_price": 32.5
   },
   {
    "code": "03.04",
    "unit": "ud",
    "short_description": "Termo eléctrico de 100 l",
    "quantity": 1,
    "unit_price": 520.0
   }
  ],
  "chapters": []
 },
 {
  "code": "04",
  "title": "Electricidad y telecomunicaciones",
  "items": [
   {
    "code": "04.01",
    "unit": "ud",
    "short_description": "Cuadro general de mando y protección",
    "quantity": 1,
    "unit_price": 980.0
   },
   {
    "code": "04.02",
    "unit": "ud",
    "short_description": "Punto de luz sencillo o conmutado",
    "quantity": 46,
    "unit_price": 42.0
   },
   {
    "code": "04.03",
    "unit": "ud",
    "short_description": "Toma de corriente de 16 A",
    "quantity": 58,
    "unit_price": 39.0
   },
   {
    "code": "04.04",
    "unit": "ud",
    "short_description": "Toma de TV y datos",
    "quantity": 9,
    "unit_price": 65.0
   },
   {
    "code": "04.05",
    "unit": "ud",
    "short_description": "Downlight LED empotrado",
    "quantity": 32,
    "unit_price": 48.0
   }
  ],
  "chapters": []
 },
 {
  "code": "05",
  "title": "Climatización",
  "items": [
   {
    "code": "05.01",
    "unit": "ud",
    "short_description": "Aire acondicionado por conductos con bomba de calor",
    "quantity": 1,
    "unit_price": 6850.0
   },
   {
    "code": "05.02",
    "unit": "ud",
    "short_description": "Rejilla de impulsión lacada",
    "quantity": 8,
    "unit_price": 75.0
   }
  ],
  "chapters": []
 },
 {
  "code": "06",
  "title": "Alicatados y solados",
  "items": [
   {
    "code": "06.01",
    "unit": "m2",
    "short_description": "Alicatado porcelánico en baños",
    "quantity": 48,
    "unit_price": 52.0
   },
   {
    "code": "06.02",
    "unit": "m2",
    "short_description": "Pavimento porcelánico en baños y cocina",
    "quantity": 22,
    "unit_price": 48.0
   },
   {
    "code": "06.03",
    "unit": "m2",
    "short_description": "Tarima de roble multicapa",
    "quantity": 70,
    "unit_price": 58.0
   },
   {
    "code": "06.04",
    "unit": "m",
    "short_description": "Rodapié lacado blanco de 10 cm",
    "quantity": 95,
    "unit_price": 14.5
   }
  ],
  "chapters": []
 },
 {
  "code": "07",
  "title": "Carpintería interior",
  "items": [
   {
    "code": "07.01",
    "unit": "ud",
    "short_description": "Puerta de paso lacada blanca",
    "quantity": 7,
    "unit_price": 420.0
   },
   {
    "code": "07.02",
    "unit": "ud",
    "short_description": "Puerta corredera en cajón",
    "quantity": 2,
    "unit_price": 690.0
   },
   {
    "code": "07.03",
    "unit": "ud",
    "short_description": "Armario empotrado, frente e interior",
    "quantity": 3,
    "unit_price": 1250.0
   }
  ],
  "chapters": []
 },
 {
  "code": "08",
  "title": "Carpintería exterior",
  "items": [
   {
    "code": "08.01",
    "unit": "ud",
    "short_description": "Ventana de aluminio con rotura de puente térmico",
    "quantity": 6,
    "unit_price": 980.0
   },
   {
    "code": "08.02",
    "unit": "ud",
    "short_description": "Balconera de aluminio de dos hojas",
    "quantity": 2,
    "unit_price": 1450.0
   }
  ],
  "chapters": []
 },
 {
  "code": "09",
  "title": "Cocina",
  "items": [
   {
    "code": "09.01",
    "unit": "m",
    "short_description": "Mobiliario de cocina, muebles altos y bajos",
    "quantity": 5.2,
    "unit_price": 950.0
   },
   {
    "code": "09.02",
    "unit": "m",
    "short_description": "Encimera porcelánica de 12 mm",
    "quantity": 5.2,
    "unit_price": 320.0
   },
   {
    "code": "09.03",
    "unit": "ud",
    "short_description": "Electrodomésticos (partida alzada)",
    "quantity": 1,
    "unit_price": 3200.0
   }
  ],
  "chapters": []
 },
 {
  "code": "10",
  "title": "Sanitarios y grifería",
  "items": [
   {
    "code": "10.01",
    "unit": "ud",
    "short_description": "Inodoro suspendido con cisterna empotrada",
    "quantity": 2,
    "unit_price": 480.0
   },
   {
    "code": "10.02",
    "unit": "ud",
    "short_description": "Lavabo con mueble",
    "quantity": 2,
    "unit_price": 620.0
   },
   {
    "code": "10.03",
    "unit": "ud",
    "short_description": "Plato de ducha y mampara",
    "quantity": 2,
    "unit_price": 890.0
   },
   {
    "code": "10.04",
    "unit": "ud",
    "short_description": "Grifería termostática de ducha",
    "quantity": 2,
    "unit_price": 340.0
   },
   {
    "code": "10.05",
    "unit": "ud",
    "short_description": "Grifería de lavabo",
    "quantity": 2,
    "unit_price": 160.0
   }
  ],
  "chapters": []
 },
 {
  "code": "11",
  "title": "Pintura",
  "items": [
   {
    "code": "11.01",
    "unit": "m2",
    "short_description": "Pintura plástica lisa en paramentos",
    "quantity": 420,
    "unit_price": 7.9
   },
   {
    "code": "11.02",
    "unit": "m2",
    "short_description": "Pintura plástica en techos",
    "quantity": 88,
    "unit_price": 6.8
   }
  ],
  "chapters": []
 },
 {
  "code": "12",
  "title": "Seguridad, residuos y limpieza",
  "items": [
   {
    "code": "12.01",
    "unit": "ud",
    "short_description": "Seguridad y salud",
    "quantity": 1,
    "unit_price": 950.0
   },
   {
    "code": "12.02",
    "unit": "ud",
    "short_description": "Limpieza final y ayudas de albañilería",
    "quantity": 1,
    "unit_price": 1794.7
   }
  ],
  "chapters": []
 }
]
