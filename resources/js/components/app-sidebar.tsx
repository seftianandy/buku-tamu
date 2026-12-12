import { Link, usePage } from '@inertiajs/react';
import {
    Building2,
    CloudDownload,
    Contact,
    DatabaseBackup,
    History,
    ImageIcon,
    LayoutGrid,
    ListOrdered,
    MonitorPlay,
    Printer,
    Settings,
    ScanFace,
    Users,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { index as backups } from '@/routes/backups';
import { index as updates } from '@/routes/updates';
import { edit as configuration } from '@/routes/configuration';
import { index as advertisements } from '@/routes/advertisements';
import { dashboard, display, kiosk } from '@/routes';
import { index as printerAgent } from '@/routes/printer-agent';
import { index as departments } from '@/routes/departments';
import { index as queue } from '@/routes/queue';
import { index as users } from '@/routes/users';
import { index as visitors } from '@/routes/visitors';
import { index as visits } from '@/routes/visits';
import type { NavItem } from '@/types';

function mainNavItems(isAdmin: boolean): NavItem[] {
    return [
        {
            title: 'Dashboard',
            href: dashboard(),
            icon: LayoutGrid,
        },
        {
            title: 'Antrean',
            href: queue(),
            icon: ListOrdered,
        },
        {
            title: 'Riwayat',
            href: visits(),
            icon: History,
        },
        {
            title: 'Mode kiosk',
            href: kiosk(),
            icon: ScanFace,
        },
        {
            title: 'Layar antrean',
            href: display(),
            icon: MonitorPlay,
        },
        ...(isAdmin
            ? [
                  {
                      title: 'Data tamu',
                      href: visitors(),
                      icon: Contact,
                  },
                  {
                      title: 'Department',
                      href: departments(),
                      icon: Building2,
                  },
                  {
                      title: 'Iklan layar',
                      href: advertisements(),
                      icon: ImageIcon,
                  },
                  {
                      title: 'Printer agent',
                      href: printerAgent(),
                      icon: Printer,
                  },
                  {
                      title: 'Konfigurasi',
                      href: configuration(),
                      icon: Settings,
                  },
                  {
                      title: 'Backup & restore',
                      href: backups(),
                      icon: DatabaseBackup,
                  },
                  {
                      title: 'Pembaruan aplikasi',
                      href: updates(),
                      icon: CloudDownload,
                  },
                  {
                      title: 'Pengguna',
                      href: users(),
                      icon: Users,
                  },
              ]
            : []),
    ];
}

export function AppSidebar() {
    const { auth } = usePage().props;

    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href={dashboard()} prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                <NavMain
                    items={mainNavItems(auth.user?.role === 'admin')}
                    label="Menu"
                />
            </SidebarContent>

            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
