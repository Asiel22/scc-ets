import swaggerJSDoc, { type Options } from 'swagger-jsdoc';

const options: Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'API SCC (Sistema de Control de Circulación)',
      version: '1.0.0',
      description: 'API REST para gestión de infracciones y grúas',
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        apiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'x-api-key',
        },
      },
    },
  },
  apis: [
    process.env.NODE_ENV === 'production'
      ? './dist/**/*.js'
      : './src/**/*.ts',
  ],
};

export const swaggerSpec = swaggerJSDoc(options);
