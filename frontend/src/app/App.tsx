import { MotionConfig } from 'framer-motion';
import { RouterProvider } from 'react-router-dom';

import { Providers } from '@/app/providers';
import { router } from '@/app/router';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Providers>
        <RouterProvider router={router} future={{ v7_startTransition: true }} />
      </Providers>
    </MotionConfig>
  );
}
