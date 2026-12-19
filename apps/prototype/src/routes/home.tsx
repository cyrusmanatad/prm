import { createRoute } from '@tanstack/react-router';
import { Start } from '../screens/start';
import { rootRoute } from './root';

export const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: Start });
