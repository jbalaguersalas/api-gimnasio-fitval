# API del gimnasio FitVal

Práctica del bootcamp de Full Stack de The Bridge.

He construido la API que usaría la web del gimnasio FitVal: guarda los datos del gimnasio y responde a lo que la web le pide.

La base de datos es la del gimnasio que diseñé antes en SQL: planes, socios, tarjetas, monitores, clases y reservas. Encima he montado la API con NestJS y le he añadido usuarios con contraseña.

## En internet

- API: https://api-gimnasio-fitval.onrender.com/api/v1/health
- Documentación (Swagger): https://api-gimnasio-fitval.onrender.com/docs

Está en Render con la base de datos en Supabase. La primera petición puede tardar un minuto si la API estaba dormida.

## Qué hace

- Muestra los planes y sus precios.
- Muestra el horario de clases, con su sala, hora y monitor.
- Permite registrarse y entrar con correo y contraseña.
- Solo el personal del gimnasio puede crear y borrar clases.

## Rutas

Todas empiezan por `/api/v1` (la lista de clases por páginas está en `/api/v2/classes`).

| Método | Ruta | Quién puede | Qué hace |
|---|---|---|---|
| GET | `/health` | Cualquiera | Comprueba que la API llega a PostgreSQL |
| GET | `/plans` | Cualquiera | Planes ordenados de más barato a más caro |
| GET | `/classes` | Cualquiera | Horario de clases. Con `?activity=yoga` filtra por actividad |
| GET | `/classes/:id` | Cualquiera | Una clase con el nombre de su monitor |
| POST | `/classes` | Personal | Crea una clase (`activity`, `room`, `startsAt`, `spots`, `trainerId`) |
| DELETE | `/classes/:id` | Personal | Borra una clase si no tiene reservas |
| POST | `/auth/register` | Cualquiera | Crea un usuario con email y contraseña (mínimo 8 caracteres) |
| POST | `/auth/login` | Cualquiera | Devuelve un `accessToken` |
| GET | `/auth/me` | Con token | Devuelve el usuario del token |
| GET | `/trainers/:id` | Cualquiera | Un monitor con sus especialidades |
| POST | `/trainers` | Personal | Da de alta un monitor con sus especialidades |
| POST | `/trainers/:id/photo` | Personal | Sube la foto del monitor (campo `photo`) |

Las rutas protegidas piden la cabecera `Authorization: Bearer <token>`. Todo usuario nuevo se crea como `member`. Para que alguien sea personal hay que cambiarle el rol a `staff` en la tabla `users`.

## Seguridad

- Las contraseñas se guardan cifradas.
- Las consultas están protegidas contra ataques a la base de datos.
- No se puede borrar una clase que ya tiene reservas.

Más en concreto: las contraseñas pasan por argon2 antes de guardarse. Todas las consultas usan parámetros (`$1`, `$2`) en vez de pegar el texto del usuario dentro del SQL. Y la API rechaza cualquier campo del body que no esté en el DTO. Además, Helmet añade las cabeceras de seguridad, hay un límite de peticiones (más estricto en el login), el token se firma solo con HS256 y la API no arranca si falta `JWT_SECRET`. En GitHub, CodeQL revisa el código, Dependabot vigila las dependencias y la CI ejecuta `npm audit` en cada pull request.

## Cómo arrancarlo en mi ordenador

```bash
docker compose up -d                                              # PostgreSQL 17 en el puerto 5434
docker exec -i postgres-fitval psql -U alumno -d fitval < database/schema.sql   # tablas y datos de prueba
npm install
cp .env.example .env
npm run start:dev                                                 # http://localhost:3000/api
```

En el `.env` hay que poner `DATABASE_URL` con la contraseña del `compose.yaml` y un `JWT_SECRET` cualquiera para firmar los tokens.

Antes de subir cambios:

- `npm run lint` revisa el código y falla si hay errores. `npm run lint:fix` corrige los que se pueden arreglar solos.
- `npm run format:check` comprueba el formato de Prettier. `npm run format` lo arregla.
- `npm test` pasa los tests unitarios y `npm run test:e2e` los de la API entera (necesita la base de datos arrancada).
- `npm run test:cov:all` pasa los dos a la vez y mide la cobertura real (alrededor del 88 % de las líneas). Si baja del mínimo (80 % de líneas, 60 % de ramas), falla, también en la CI. También necesita la base de datos.

GitHub Actions hace estas mismas comprobaciones en cada pull request.

## Cómo he trabajado

La rama `main` está protegida, así que cada parte la he hecho en su rama y la he subido con una pull request. En [`docs/prs/`](docs/prs) están las plantillas de las cinco pull requests, con las pruebas que había que hacer en cada una:

1. Conectar con PostgreSQL.
2. Planes y clases.
3. Crear y borrar clases.
4. Registro y login.
5. Solo el personal crea y borra clases.

Las respuestas a las preguntas de la práctica están en [`respuestas.md`](respuestas.md).

## Tecnologías

NestJS, PostgreSQL, Docker y GitHub.

- **NestJS** con TypeScript, `class-validator` para validar lo que llega y `@nestjs/jwt` para los tokens.
- **PostgreSQL 17** con la librería `pg`, escribiendo el SQL a mano.
- **argon2** para cifrar las contraseñas.
- **Docker** para la base de datos.
- **GitHub Actions** para revisar el código en cada pull request.
