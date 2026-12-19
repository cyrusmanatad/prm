import { RouterProvider } from '@tanstack/react-router';
import { TooltipProvider } from '@weavdash/ui/tooltip';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { router } from './router';
import './styles.css';

const container = document.getElementById('root');
if (!container) throw new Error('index.html has no #root element.');

createRoot(container).render(
    <StrictMode>
        <TooltipProvider>
            <RouterProvider router={router} />
        </TooltipProvider>
    </StrictMode>,
);
