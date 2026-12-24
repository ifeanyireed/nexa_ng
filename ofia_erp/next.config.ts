import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "192.168.100.174",
    "*.192.168.100.174.nip.io",
    "*.192.168.100.174.sslip.io",
    "192.168.100.49",
    "*.192.168.100.49.nip.io",
    "*.192.168.100.49.sslip.io",
    "102.88.168.82",
    "102.88.167.109",
  ],
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [
      {
        source: '/erp/ops/crm',
        destination: '/erp/admin/crm/sales_closer',
        permanent: false,
      },
      {
        source: '/erp/ops/calls',
        destination: '/erp/admin/crm/sales_closer/calls',
        permanent: false,
      },
      {
        source: '/ops/crm',
        destination: '/erp/admin/crm/sales_closer',
        permanent: false,
      },
      {
        source: '/ops/calls',
        destination: '/erp/admin/crm/sales_closer/calls',
        permanent: false,
      },
      {
        source: '/erp/ops/mobility',
        destination: '/erp/admin/mobility',
        permanent: false,
      },
      {
        source: '/erp/ops/mobility/:path*',
        destination: '/erp/admin/mobility/:path*',
        permanent: false,
      },
      {
        source: '/ops/mobility',
        destination: '/erp/admin/mobility',
        permanent: false,
      },
      {
        source: '/ops/mobility/:path*',
        destination: '/erp/admin/mobility/:path*',
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/",
        has: [
          {
            type: "host",
            value: "(?!www|app|admin|erp)(?<tenant>[^.]+)\\..*",
          }
        ],
        destination: "/erp/admin",
      },
      { source: '/admin', destination: '/erp/admin' },
      { source: '/admin/:path*', destination: '/erp/admin/:path*' },
      { source: '/accountant', destination: '/erp/accountant' },
      { source: '/accountant/:path*', destination: '/erp/accountant/:path*' },
      { source: '/billing', destination: '/erp/accountant/billing' },
      { source: '/billing/:path*', destination: '/erp/accountant/billing/:path*' },
      { source: '/expense', destination: '/erp/accountant/expense' },
      { source: '/expense/:path*', destination: '/erp/accountant/expense/:path*' },
      { source: '/accounting', destination: '/erp/accountant/accounting' },
      { source: '/accounting/:path*', destination: '/erp/accountant/accounting/:path*' },
      { source: '/budget', destination: '/erp/accountant/budget' },
      { source: '/budget/:path*', destination: '/erp/accountant/budget/:path*' },
      { source: '/reporting', destination: '/erp/accountant/reporting' },
      { source: '/reporting/:path*', destination: '/erp/accountant/reporting/:path*' },
      { source: '/hr', destination: '/erp/hr' },
      { source: '/hr/:path*', destination: '/erp/hr/:path*' },
      { source: '/md', destination: '/erp/md' },
      { source: '/md/:path*', destination: '/erp/md/:path*' },
      { source: '/employee', destination: '/erp/employee' },
      { source: '/employee/:path*', destination: '/erp/employee/:path*' },
      { source: '/manager', destination: '/erp/manager' },
      { source: '/manager/:path*', destination: '/erp/manager/:path*' },
      { source: '/marketer', destination: '/erp/marketer' },
      { source: '/marketer/:path*', destination: '/erp/marketer/:path*' },
      { source: '/pos', destination: '/erp/admin/shop/pos' },
      { source: '/pos/:path*', destination: '/erp/admin/shop/pos/:path*' },
      { source: '/inventory', destination: '/erp/admin/shop/inventory' },
      { source: '/inventory/:path*', destination: '/erp/admin/shop/inventory/:path*' },
      { source: '/logistics', destination: '/erp/admin/logistics' },
      { source: '/logistics/:path*', destination: '/erp/admin/logistics/:path*' },
      { source: '/referrals', destination: '/erp/admin/shop/referrals' },
      { source: '/referrals/:path*', destination: '/erp/admin/shop/referrals/:path*' },
      { source: '/users', destination: '/erp/admin/users' },
      { source: '/users/:path*', destination: '/erp/admin/users/:path*' },
      { source: '/ops/calls', destination: '/erp/ops/calls' },
      { source: '/ops/calls/:path*', destination: '/erp/ops/calls/:path*' },
      { source: '/ops/crm', destination: '/erp/ops/crm' },
      { source: '/ops/crm/:path*', destination: '/erp/ops/crm/:path*' },
      { source: '/ops/dispatch', destination: '/erp/ops/dispatch' },
      { source: '/ops/dispatch/:path*', destination: '/erp/ops/dispatch/:path*' },
      { source: '/ops', destination: '/erp/ops/crm' },
      { source: '/mobility', destination: '/erp/admin/mobility' },
      { source: '/mobility/:path*', destination: '/erp/admin/mobility/:path*' },
      { source: '/reset-password', destination: '/erp/reset-password' }
    ];
  }
};

export default nextConfig;
