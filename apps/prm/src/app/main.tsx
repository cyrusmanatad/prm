import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { TooltipProvider } from '@weavdash/ui/tooltip';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { workspaceInAddress } from '../lib/session/address';
import { ServicesProvider } from '../lib/session/context';
import { followTrail } from '../lib/trail';
import { addressAfterEnd } from './after-end';
import { AppErrorBoundary } from './error-boundary';
import { router } from './router';
import { createServices } from './services';
import './styles.css';

const container = document.getElementById('root');
if (!container) throw new Error('index.html has no #root element.');

// A full page load, so that nothing of the ended session stays in memory. It takes the place of the private page.
const services = createServices((reason) => window.location.replace(addressAfterEnd(reason, window.location)));
void services.session.start(workspaceInAddress(window.location.pathname));

followTrail(router.history);
createRoot(container).render(
    <StrictMode>
        <AppErrorBoundary>
            <ServicesProvider services={services}>
                <QueryClientProvider client={services.queryClient}>
                    <TooltipProvider>
                        <RouterProvider router={router} />
                    </TooltipProvider>
                </QueryClientProvider>
            </ServicesProvider>
        </AppErrorBoundary>
    </StrictMode>,
);
