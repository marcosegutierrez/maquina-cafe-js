import express from 'express';
import router from './routes/index.route.js';
import { __dirname } from './utils.js';
import session from 'express-session';
import config from './config.js';
import MongoStore from 'connect-mongo';
import { globalLimiter } from './middlewares/rateLimit.js';
import helmet from 'helmet';
import cors from 'cors';
import { errorHandler } from './middlewares/errorHandler.js';
import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "./docs/swagger.js";

const app = express();

export const sessionStore = MongoStore.create({
    mongoUrl: config.MONGO_URL,
    autoRemove: process.env.NODE_ENV === "test" ? "disabled" : "native"
});

app
    .use(express.json())
    .use(express.urlencoded({ extended: true }))
    .use(express.static(__dirname + '/public'))
    .use(session({
        secret: config.SECRET_KEY,
        resave: false,
        saveUninitialized: false,
        store: sessionStore,
        cookie: {
            maxAge: 1000 * 60 * 10, // 10 min
            httpOnly: true
        }
    }))
    .use(helmet())
    .use(cors())
    .use(globalLimiter);

app
    .use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec))
    .use('/api/v1', router)
    .use(errorHandler);

export default app;