import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import shadcnPlugin from "@shadcn/lint";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "node_modules/**",
    "scratch/**",
    ".agents/**",
    "tests/**",
    ".migration/**",
    "scripts/**",
  ]),
  {
    plugins: {
      shadcn: shadcnPlugin,
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-empty-object-type": "off",
      "react/no-unescaped-entities": "warn",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/incompatible-library": "off",
      "react-hooks/rules-of-hooks": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/immutability": "warn",
      "prefer-const": "warn",
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          ignoreImports: [
            "@/components/shared/status-badge",
            "@/components/shared/status-progress",
            "@/components/shared/app-button",
            "@/components/ui/metric-card",
          ],
          contracts: [
            {
              pattern: "Table*",
              allow: ["layout", "typography", "color", "spacing", "shape", "motion"],
            },
            {
              pattern: "Label",
              allow: ["layout", "typography", "spacing"],
            },
            {
              pattern: "Card*",
              allow: ["layout", "typography", "spacing", "shape", "color", "effects", "motion"],
            },
            {
              pattern: "Dialog*",
              allow: ["layout", "typography", "spacing", "color", "shape", "effects", "motion"],
            },
            {
              pattern: "Drawer*",
              allow: ["layout", "typography", "spacing", "color", "shape", "effects", "motion"],
            },
            {
              pattern: "Sheet*",
              allow: ["layout", "typography", "spacing", "color", "shape"],
            },
            {
              pattern: "Popover*",
              allow: ["layout", "typography", "spacing", "color", "shape", "effects", "motion"],
            },
            {
              pattern: "Tooltip*",
              allow: ["layout", "typography", "spacing", "color", "shape", "motion"],
            },
            {
              pattern: "Select*",
              allow: ["layout", "typography", "spacing", "color", "shape", "effects"],
            },
            {
              pattern: "ScrollArea",
              allow: ["layout", "color", "shape", "spacing"],
            },
            {
              pattern: "Tabs*",
              allow: ["layout", "typography", "color", "spacing", "shape", "effects"],
            },
            {
              pattern: "Kbd",
              allow: ["layout", "typography", "color", "spacing", "shape", "effects"],
            },
            {
              pattern: "ToggleGroup*",
              allow: ["layout", "spacing", "shape"],
            },
            {
              pattern: "Collapsible*",
              allow: ["layout", "color", "spacing", "shape", "effects", "motion"],
            },
            {
              pattern: "Progress",
              allow: ["layout", "color", "shape"],
            },
            {
              pattern: "Slider",
              allow: ["layout", "spacing"],
            },
            {
              pattern: "Pagination*",
              allow: ["layout", "spacing", "effects"],
            },
            {
              pattern: "Skeleton",
              allow: ["layout", "shape", "color", "motion"],
            },
            {
              pattern: "Empty*",
              allow: ["layout", "typography", "spacing", "color", "shape", "effects"],
            },
            {
              pattern: "Alert*",
              allow: ["layout", "typography", "spacing", "shape", "color", "effects", "motion"],
            },
            {
              pattern: "Accordion*",
              allow: ["layout", "typography", "spacing", "color"],
            },
            {
              pattern: "Badge*",
              allow: ["layout", "typography"],
            },
            {
              pattern: "Input*",
              allow: ["layout", "typography", "color", "spacing", "shape", "effects"],
            },
            {
              pattern: "Avatar*",
              allow: ["layout", "typography", "color", "shape"],
            },
            {
              pattern: "Sidebar*",
              allow: ["layout", "typography", "color", "spacing", "shape", "motion", "effects"],
            },
            {
              pattern: "Item*",
              allow: ["layout", "typography", "spacing", "color", "shape", "effects", "motion"],
            },
            {
              pattern: "Calendar",
              allow: ["layout", "typography", "color", "spacing"],
            },
            {
              pattern: "Breadcrumb*",
              allow: ["layout", "typography", "color", "spacing", "motion"],
            },
            {
              pattern: "Command*",
              allow: ["layout", "typography", "color", "spacing", "shape"],
            },
            {
              pattern: "Separator",
              allow: ["layout", "color", "spacing", "effects"],
            },
            {
              pattern: "Textarea",
              allow: ["layout", "typography", "shape"],
            },
            {
              pattern: "Field*",
              allow: ["layout", "spacing", "color", "typography"],
            },
            {
              pattern: "ButtonGroup*",
              allow: ["layout", "spacing", "color", "typography", "effects"],
            },
            {
              pattern: "DropdownMenu*",
              allow: ["layout", "typography", "spacing", "color", "shape", "effects", "motion"],
            },
            {
              pattern: "Banner*",
              allow: ["layout", "typography", "spacing", "color", "shape", "effects"],
            },
            {
              pattern: "Bubble*",
              allow: ["layout", "typography", "shape", "effects"],
            },
            {
              pattern: "Message*",
              allow: ["layout", "spacing", "color"],
            },
            {
              pattern: "Marker*",
              allow: ["layout", "color"],
            },
            {
              pattern: "MetricCard",
              allow: ["layout", "typography", "spacing", "color", "shape", "effects", "motion"],
            },
          ],
        },
      ],
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: [
            "typography",
            "spacing",
            "shape",
            "color",
            "effects",
            "motion",
            "layout",
          ],
        },
      ],
      "shadcn/no-raw-colors": [
        "error",
        {
          allow: [
            "*-amber-*",
            "*-blue-*",
            "*-emerald-*",
            "*-indigo-*",
            "*-purple-*",
            "*-violet-*",
            "*-rose-*",
            "*-red-*",
            "text-white",
            "bg-white",
            "border-white",
            "fill-white",
            "ring-*",
            "hover:*",
          ],
        },
      ],
      "shadcn/no-inline-styles": "error",
      "shadcn/no-unknown-classes": [
        "error",
        {
          allow: [
            "bento-*",
            "hero-*",
            "floating-*",
            "connector-*",
            "step-*",
            "why-*",
            "security-*",
            "workflow-*",
            "module-*",
            "reveal-*",
            "swap-icon-svg",
            "container-wrapper",
            "faq-card",
            "animate-spin-slow",
            "flow-dot-*",
            "flow-spin-slow",
            "scan-shimmer-beam",
          ],
        },
      ],
      "shadcn/require-static-classes": [
        "error",
        {
          ignoreImports: [
            "@/components/shared/status-badge",
            "@/components/shared/status-progress",
            "@/components/shared/app-button",
            "@/components/ui/metric-card",
          ],
        },
      ],
    },
  },
  {
    files: [
      "components/ui/**",
      "components/shared/responsive-dialog.tsx",
      "components/shared/status-progress.tsx",
      "components/shared/status-badge.tsx",
      "components/shared/app-button.tsx",
    ],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "shadcn/no-restyle": "off",
      "shadcn/no-raw-colors": "off",
      "shadcn/no-inline-styles": "off",
      "shadcn/no-unknown-classes": "off",
      "shadcn/require-static-classes": "off",
      "shadcn/no-arbitrary-values": "off",
    },
  },
  {
    files: [
      "app/icon.tsx",
      "app/apple-icon.tsx",
      "app/opengraph-image.tsx",
      "app/twitter-image.tsx",
      "components/landing/preloader.tsx",
    ],
    rules: {
      "shadcn/no-raw-colors": "off",
      "shadcn/no-inline-styles": "off",
    },
  },
]);

export default eslintConfig;
