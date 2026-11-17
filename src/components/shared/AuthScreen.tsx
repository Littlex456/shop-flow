import React, { useState } from 'react';
import { LogIn, ShieldCheck, Smartphone, WifiOff } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { useShop } from '@/src/contexts/ShopContext';
import { PWAInstallButton } from '@/src/components/shared/PWAInstallButton';

export const AuthScreen: React.FC = () => {
  const { signInWithGoogle } = useShop();
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-zinc-950 p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <img
            src="/src/assets/images/shopflow_store_logo_1794915409340.jpg"
            alt="ShopFlow"
            referrerPolicy="no-referrer"
            className="h-16 w-16 rounded-2xl object-cover border border-slate-200 dark:border-zinc-800 shadow-sm"
          />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
              ShopFlow
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
              Retail Inventory &amp; Point of Sale Workspace
            </p>
          </div>
        </div>

        <Card>
          <CardContent className="p-6 space-y-5">
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                Shop Owner Sign In
              </h2>
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Sign in with your verified Google account to access your store inventory, POS counter, and multi-device sync.
              </p>
            </div>

            <Button
              size="lg"
              className="w-full"
              onClick={() => void handleSignIn()}
              disabled={signingIn}
            >
              <LogIn className="h-4 w-4" />
              <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
            </Button>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
              <div className="flex flex-col items-center text-center gap-1.5 py-1">
                <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <span>Owner-Only</span>
              </div>
              <div className="flex flex-col items-center text-center gap-1.5 py-1">
                <WifiOff className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <span>Offline POS</span>
              </div>
              <div className="flex flex-col items-center text-center gap-1.5 py-1">
                <Smartphone className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <span>Multi-Device</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-center">
          <PWAInstallButton />
        </div>
      </div>
    </div>
  );
};
