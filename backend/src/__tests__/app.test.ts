import request from 'supertest';
import app from '../app';

describe('App Endpoints', () => {
  describe('GET /health', () => {
    it('should return a 200 OK status', async () => {
      const res = await request(app).get('/health');
      expect(res.statusCode).toEqual(200);
      expect(res.body).toHaveProperty('status', 'ok');
      expect(res.body).toHaveProperty('ts');
    });
  });

  describe('404 Not Found', () => {
    it('should return 404 for an unknown route', async () => {
      const res = await request(app).get('/api/unknown-route');
      expect(res.statusCode).toEqual(404);
      expect(res.body).toHaveProperty('success', false);
      expect(res.body).toHaveProperty('message');
    });
  });
});
