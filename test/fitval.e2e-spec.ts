import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../src/app.config';
import { AppModule } from '../src/app.module';

const newClass = {
  activity: 'Fuerza',
  room: 'Sala 3',
  startsAt: '2026-11-10T18:00:00Z',
  spots: 15,
  trainerId: 4,
};

describe('API de FitVal', () => {
  let app: INestApplication<App>;
  let pool: Pool;
  let memberToken: string;
  let staffToken: string;

  // Cada ejecución usa emails nuevos para no chocar con usuarios de otras ejecuciones
  const memberEmail = `test-${Date.now()}@fitval.com`;
  const staffEmail = `staff-${Date.now()}@fitval.com`;

  async function registerAndLogin(email: string): Promise<string> {
    const user = { email, password: '12345678' };
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(user);
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send(user);
    return (login.body as { accessToken: string }).accessToken;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    pool = app.get(Pool);

    memberToken = await registerAndLogin(memberEmail);

    // La API no deja registrarse como staff: se sube el rol con SQL, como haría un admin.
    // Funciona aunque el token sea de antes, porque AuthGuard lee el rol de la base de datos.
    staffToken = await registerAndLogin(staffEmail);
    await pool.query("UPDATE users SET role = 'staff' WHERE email = $1", [
      staffEmail,
    ]);
  });

  afterAll(async () => {
    // Borra los usuarios de prueba para dejar la base de datos como estaba
    await pool.query('DELETE FROM users WHERE email = ANY($1)', [
      [memberEmail, staffEmail],
    ]);
    await pool.end();
    await app.close();
  });

  it('GET /api/v1/health responde 200', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'fitval' });
  });

  it('GET /api/v1/classes responde 200 con un array', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/classes');

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
  });

  it('GET /api/v1/classes/abc responde 400', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/v1/classes/abc',
    );

    expect(response.status).toBe(400);
  });

  it('GET /api/v1/classes/999999 responde 404', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/v1/classes/999999',
    );

    expect(response.status).toBe(404);
  });

  it('POST /api/v1/classes sin token responde 401', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/classes')
      .send(newClass);

    expect(response.status).toBe(401);
  });

  it('login con la contraseña mal responde 401', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'ana@gym.com', password: 'contraseña-mal' });

    expect(response.status).toBe(401);
  });

  it('POST /api/v1/classes con token de socio responde 403', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/classes')
      .set('Authorization', `Bearer ${memberToken}`)
      .send(newClass);

    expect(response.status).toBe(403);
  });

  it('GET /api/v2/classes?page=1&limit=3 trae 3 clases', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/v2/classes?page=1&limit=3',
    );

    expect(response.status).toBe(200);
    expect((response.body as { data: unknown[] }).data).toHaveLength(3);
  });

  it('GET /api/v2/classes?limit=100 responde 400', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/v2/classes?limit=100',
    );

    expect(response.status).toBe(400);
  });

  it('un 404 tiene path y timestamp', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/v1/classes/999999',
    );

    expect(response.body).toHaveProperty('path', '/api/v1/classes/999999');
    expect(response.body).toHaveProperty('timestamp');
  });

  it('las respuestas no llevan x-powered-by', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/plans');

    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('las respuestas llevan una CSP sin comodines y Permissions-Policy', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/plans');
    const csp = response.headers['content-security-policy'];

    expect(csp).toContain("font-src 'self' data:");
    expect(csp).not.toContain('https:');
    expect(response.headers['permissions-policy']).toContain('camera=()');
  });

  it('GET /api/v1/trainers/1 trae a Carla con sus especialidades', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/v1/trainers/1',
    );

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('specialties', [
      'Ciclo indoor',
      'Fuerza',
    ]);
  });

  it('subir una foto sin token responde 401', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/trainers/1/photo')
      .attach('photo', Buffer.from('hola'), 'foto.png');

    expect(response.status).toBe(401);
  });

  it('POST /api/v1/classes con token de staff crea la clase (201)', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/classes')
      .set('Authorization', `Bearer ${staffToken}`)
      .send(newClass);
    const created = response.body as { id: number };

    // Se borra antes de comprobar nada para no dejar la clase en la base de datos
    await pool.query('DELETE FROM classes WHERE id = $1', [created.id]);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      activity: 'Fuerza',
      room: 'Sala 3',
      spots: 15,
      trainerName: 'Rubén Castro',
    });
  });

  it('DELETE /api/v1/classes/:id con token de staff borra la clase (200)', async () => {
    // La clase se crea con SQL para que este test no dependa del anterior
    const inserted = await pool.query<{ id: number }>(
      `INSERT INTO classes (activity, room, starts_at, spots, trainer_id)
       VALUES ('Yoga', 'Sala 1', '2026-11-12T10:00:00Z', 10, 2)
       RETURNING id`,
    );
    const id = inserted.rows[0].id;

    const response = await request(app.getHttpServer())
      .delete(`/api/v1/classes/${id}`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id, activity: 'Yoga' });

    const after = await request(app.getHttpServer()).get(
      `/api/v1/classes/${id}`,
    );
    expect(after.status).toBe(404);
  });
});
