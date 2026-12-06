# Cartografía del mapa de consultas

HERA distribuye `atlas.json` como geometría estática para la vista de descubrimiento. Cada línea o anillo guarda los incrementos de longitud y latitud en milésimas de grado WGS84. Las anclas de rotulación conservan sus coordenadas en grados. Los perfiles y sus ubicaciones se obtienen por separado del directorio público. La distribución incluye la [licencia de Leaflet](../../../../public/leaflet-LICENSE.txt).

| Capa | Procedencia y uso |
| --- | --- |
| Países, lagos, ríos, ciudades y nombres internacionales | Natural Earth 5.1.2. Países e hidrografía a escala 1:50 millones y ciudades a escala 1:10 millones. El atlas conserva las capitales, ciudades grandes y mayor detalle de localidades en la península ibérica. Se utilizan los nombres en español disponibles en el catálogo. Las geometrías de Natural Earth están en el dominio público. [Datos originales](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson) · [Condiciones](https://www.naturalearthdata.com/about/terms-of-use/) |
| Comunidades autónomas y ciudades autónomas | Instituto Geográfico Nacional de España, recintos administrativos de segundo orden. La versión generada el 6 de diciembre de 2026 incluye las diecisiete comunidades y Ceuta y Melilla. Sus geometrías corresponden a su posición geográfica, incluidas las islas. Atribución de la obra derivada: **Obra derivada de BDLJE, CC BY 4.0, ign.es**. [Servicio de entidades del IGN](https://api-features.ign.es/collections/administrativeunit) · [Producto y condiciones de atribución](https://centrodedescargas.cnig.es/CentroDescargas/limites-municipales-provinciales-autonomicos) · [Licencia](https://creativecommons.org/licenses/by/4.0/) |

El generador simplifica juntos los límites de las comunidades. Al disolver esos mismos recintos obtiene el contorno español de la capa mundial. Los anillos de un polígono contienen primero el exterior y después los huecos.

En la vista de España se dibujan los contornos autonómicos y los límites provinciales interiores desde el zoom 4. El trazo discontinuo distingue las provincias. Sus nombres aparecen a partir de esa misma escala cuando caben entre los marcadores y otros rótulos. A escala nacional se mantienen en su ancla para no invadir la provincia vecina. Se usan los recintos de tercer orden del mismo servicio del IGN y la misma atribución BDLJE. El generador comprueba los 50 códigos provinciales, conserva únicamente las divisiones interiores y coloca cada nombre dentro de la provincia. Las comunidades uniprovinciales conservan un solo rótulo y contorno. Ceuta y Melilla figuran como ciudades autónomas.

## Actualización

En `hera-frontend`, ejecutar el generador con Node 22 y la versión indicada de Mapshaper. La herramienta se instala en la caché de npm para esta operación. Las fuentes y la herramienta de generalización solo se descargan durante la generación.

```sh
npm exec --yes --package mapshaper@0.8.19 -- node scripts/build-landing-atlas.cjs
```

El script fija la versión de Natural Earth y consulta el servicio público vigente del IGN. Al actualizar, comprobar en escritorio y móvil la rotulación de territorios colindantes y pequeños, el detalle de Canarias, Baleares, Ceuta y Melilla, y la vista mundial. La escala de estas capas sirve para situar una consulta por localidad. La ficha de cada especialista es la referencia para una dirección concreta.
