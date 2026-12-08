/**
 * Generated from docs/api/openapi.json by tools/openapi-types. Do not edit by hand:
 * run `npm run api:types` after the backend contract changes.
 */
export interface paths {
    "/api/v1/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health */
        get: operations["health_api_v1_health_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Auth Status */
        get: operations["auth_status_api_v1_auth_status_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Sign In
         * @description Makes this browser a trusted ROOM OS client (enter the owner PIN once).
         */
        post: operations["sign_in_api_v1_auth_session_post"];
        /** Sign Out */
        delete: operations["sign_out_api_v1_auth_session_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Sessions */
        get: operations["list_sessions_api_v1_auth_sessions_get"];
        put?: never;
        post?: never;
        /**
         * Sign Out Others
         * @description Signs out every other screen and phone (for example after changing the PIN).
         */
        delete: operations["sign_out_others_api_v1_auth_sessions_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/pin": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Change Pin */
        put: operations["change_pin_api_v1_auth_pin_put"];
        /**
         * Verify Pin
         * @description Checks the owner PIN. A correct PIN unlocks owner actions for 5 minutes.
         */
        post: operations["verify_pin_api_v1_auth_pin_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/lock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Lock Owner */
        post: operations["lock_owner_api_v1_auth_lock_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/setup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Complete Setup
         * @description First-run setup. Allowed once, from the ROOM OS touchscreen itself (by default).
         */
        post: operations["complete_setup_api_v1_setup_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/snapshot": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Snapshot
         * @description Everything the UI needs. The WebSocket sends the same snapshot as its first message.
         */
        get: operations["snapshot_api_v1_snapshot_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/commands": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Send Command
         * @description Queues a command. Its outcome arrives as a `command` event on the WebSocket.
         */
        post: operations["send_command_api_v1_commands_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/commands/all": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Set All Lights
         * @description All Lights On (restoring each light's last settings where supported) or Off.
         */
        post: operations["set_all_lights_api_v1_commands_all_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/devices/{device_id}/state": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Correct State
         * @description “Set state” for a one-way light: corrects what ROOM OS believes. Nothing is sent.
         */
        put: operations["correct_state_api_v1_devices__device_id__state_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/devices/{device_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Update Device */
        patch: operations["update_device_api_v1_devices__device_id__patch"];
        trace?: never;
    };
    "/api/v1/groups/{group_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Save Group */
        put: operations["save_group_api_v1_groups__group_id__put"];
        post?: never;
        /** Delete Group */
        delete: operations["delete_group_api_v1_groups__group_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/scenes/{scene_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Save Scene */
        put: operations["save_scene_api_v1_scenes__scene_id__put"];
        post?: never;
        /** Delete Scene */
        delete: operations["delete_scene_api_v1_scenes__scene_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/scenes/{scene_id}/activate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Activate Scene */
        post: operations["activate_scene_api_v1_scenes__scene_id__activate_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/routines/runs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Routine Runs */
        get: operations["routine_runs_api_v1_routines_runs_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/routines/{routine_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Save Routine */
        put: operations["save_routine_api_v1_routines__routine_id__put"];
        post?: never;
        /** Delete Routine */
        delete: operations["delete_routine_api_v1_routines__routine_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/routines/{routine_id}/run": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Run Routine */
        post: operations["run_routine_api_v1_routines__routine_id__run_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/climate/history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Climate History
         * @description Oldest first. `hours` is clamped to 1–720; points are 10 min, 1 h or 3 h apart.
         */
        get: operations["climate_history_api_v1_climate_history_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/room": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Save Room */
        put: operations["save_room_api_v1_room_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/room/versions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Room Versions */
        get: operations["room_versions_api_v1_room_versions_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/room/versions/{n}/restore": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Restore Room */
        post: operations["restore_room_api_v1_room_versions__n__restore_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Save Settings */
        put: operations["save_settings_api_v1_settings_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/system/clock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set Clock
         * @description Sets ROOM OS time by hand (an offset; the OS clock is changed only from Phase 6).
         */
        put: operations["set_clock_api_v1_system_clock_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/system/log": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** System Log */
        get: operations["system_log_api_v1_system_log_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/system/update": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Check Update */
        get: operations["check_update_api_v1_system_update_get"];
        put?: never;
        /** Apply Update */
        post: operations["apply_update_api_v1_system_update_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/system/restart": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Restart
         * @description Restarts the ROOM OS service (in-process). Clients reconnect and resync.
         */
        post: operations["restart_api_v1_system_restart_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/system/shutdown": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Shutdown */
        post: operations["shutdown_api_v1_system_shutdown_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/system/reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Reset All
         * @description Erases everything (PIN, sessions, scenes, routines, history) and starts first-run setup.
         */
        post: operations["reset_all_api_v1_system_reset_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/config": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Export Config
         * @description The configuration backup (scenes, routines, groups, room, settings, light names). No secrets.
         */
        get: operations["export_config_api_v1_config_get"];
        /** Import Config */
        put: operations["import_config_api_v1_config_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** AllLightsRequest */
        AllLightsRequest: {
            /** Power */
            power: boolean;
            /**
             * Source
             * @enum {string}
             */
            source: "panel" | "phone" | "tablet" | "desktop" | "scene" | "routine" | "master" | "system";
        };
        /** AllOffAction */
        AllOffAction: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "allOff";
        };
        /** AllOnAction */
        AllOnAction: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "allOn";
        };
        /** AnyLightOnCondition */
        AnyLightOnCondition: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "anyLightOn";
            /** Value */
            value: boolean;
        };
        /** ApiErrorBody */
        ApiErrorBody: {
            /**
             * Code
             * @enum {string}
             */
            code: "offline" | "hub_offline" | "timeout" | "rejected" | "unsupported" | "invalid" | "state_unknown" | "not_found" | "forbidden" | "conflict" | "unauthenticated" | "rate_limited";
            /** Message */
            message: string;
        };
        /** Artwork */
        Artwork: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "placeholder" | "render" | "photo" | "transparent-render";
            aspect: components["schemas"]["Aspect"];
            focal: components["schemas"]["NormPoint"];
            safeArea: components["schemas"]["NormRect"];
            /**
             * Background
             * @enum {string}
             */
            background: "opaque" | "transparent";
            /** Edgefade */
            edgeFade: number;
            variants: components["schemas"]["Variants"];
        };
        /** Aspect */
        Aspect: {
            /** W */
            w: number;
            /** H */
            h: number;
        };
        /** AssetRef */
        AssetRef: {
            /**
             * Src
             * @description Relative path inside the room package, or local:<id>. No URLs.
             */
            src: string;
            /** Width */
            width: number;
            /** Height */
            height: number;
        };
        /** AuthStatus */
        AuthStatus: {
            /** Setupcomplete */
            setupComplete: boolean;
            /** Authenticated */
            authenticated: boolean;
            /** Kind */
            kind: ("panel" | "personal") | null;
            /** Owneruntil */
            ownerUntil: string | null;
            /** Contractversion */
            contractVersion: string;
        };
        /** BrightnessCapability */
        BrightnessCapability: {
            /**
             * Mode
             * @enum {string}
             */
            mode: "continuous" | "stepped";
            /** Min */
            min: number;
            /** Max */
            max: number;
            /** Steps */
            steps?: number;
        };
        /** Capabilities */
        Capabilities: {
            power: components["schemas"]["PowerCapability"];
            brightness?: components["schemas"]["BrightnessCapability"];
            color?: components["schemas"]["ColorCapability"];
            colorTemp?: components["schemas"]["ColorTempCapability"];
            effects?: components["schemas"]["EffectsCapability"];
        };
        /** ChangePinRequest */
        ChangePinRequest: {
            /** Currentpin */
            currentPin: string;
            /** Newpin */
            newPin: string;
        };
        /** ClimateReading */
        ClimateReading: {
            /** Sensorid */
            sensorId: string;
            /** At */
            at: string;
            /** Temperaturec */
            temperatureC: number;
            /** Humidity */
            humidity: number;
            /** Simulated */
            simulated: boolean;
        };
        /** ClockRequest */
        ClockRequest: {
            /** Time */
            time: string;
            /** Pin */
            pin: string;
        };
        /** ClockStatus */
        ClockStatus: {
            /** Trusted */
            trusted: boolean;
            /**
             * Source
             * @enum {string}
             */
            source: "ntp" | "rtc" | "manual" | "host" | "none";
            /** Offsetms */
            offsetMs: number;
        };
        /** ColorCapability */
        ColorCapability: {
            /**
             * Mode
             * @enum {string}
             */
            mode: "rgb" | "presets";
            /** Presets */
            presets?: components["schemas"]["NamedColor"][];
        };
        /** ColorTempCapability */
        ColorTempCapability: {
            /**
             * Mode
             * @enum {string}
             */
            mode: "continuous" | "presets";
            /** Mink */
            minK: number;
            /** Maxk */
            maxK: number;
            /** Presets */
            presets?: number[];
        };
        /** CommandAck */
        CommandAck: {
            /** Commandid */
            commandId: string;
            /** Deviceid */
            deviceId: string;
            /**
             * Status
             * @constant
             */
            status: "pending";
        };
        /** CommandRequest */
        CommandRequest: {
            /** Deviceid */
            deviceId: string;
            patch: components["schemas"]["StatePatch"];
            /**
             * Source
             * @enum {string}
             */
            source: "panel" | "phone" | "tablet" | "desktop" | "scene" | "routine" | "master" | "system";
        };
        /** Device */
        Device: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Location */
            location: string;
            /**
             * Kind
             * @constant
             */
            kind: "light";
            /** Controller */
            controller: string;
            /** Model */
            model: string;
            /**
             * Transport
             * @enum {string}
             */
            transport: "ir" | "ble" | "rf" | "wifi" | "wired";
            /** Hubid */
            hubId: string | null;
            /**
             * Feedback
             * @enum {string}
             */
            feedback: "none" | "readback";
            capabilities: components["schemas"]["Capabilities"];
            /**
             * Profilestatus
             * @enum {string}
             */
            profileStatus: "provisional" | "verified";
            /** Aliases */
            aliases: string[];
            /** Groupids */
            groupIds: string[];
            /** Simulated */
            simulated: boolean;
            /** Notes */
            notes: string;
        };
        /** DeviceRoutineAction */
        DeviceRoutineAction: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "device";
            /** Deviceid */
            deviceId: string;
            patch: components["schemas"]["StatePatch"];
        };
        /**
         * DeviceState
         * @description What ROOM OS believes about a light, and how it knows: confirmed (read back), assumed (sent,
         *     one-way or not read back) or unknown (no information, e.g. after a restart).
         */
        DeviceState: {
            /** Deviceid */
            deviceId: string;
            /** Online */
            online: boolean;
            /** Power */
            power: boolean | null;
            /** Brightness */
            brightness: number | null;
            /** Mode */
            mode: ("white" | "color" | "effect") | null;
            color: components["schemas"]["Rgb"] | null;
            /** Colortemp */
            colorTemp: number | null;
            /** Effect */
            effect: string | null;
            /**
             * Confidence
             * @enum {string}
             */
            confidence: "confirmed" | "assumed" | "unknown";
            /**
             * Source
             * @enum {string}
             */
            source: "panel" | "phone" | "tablet" | "desktop" | "scene" | "routine" | "master" | "system" | "initial" | "restart" | "readback" | "correction";
            /** Updatedat */
            updatedAt: string;
            pending: components["schemas"]["PendingCommand"] | null;
            lastError: components["schemas"]["StateError"] | null;
        };
        /** DeviceUpdate */
        DeviceUpdate: {
            /** Name */
            name?: string;
            /** Location */
            location?: string;
            /** Aliases */
            aliases?: string[];
        };
        /** DisplaySettings */
        DisplaySettings: {
            /** Brightness */
            brightness: number;
            /** Sleepafterwallsec */
            sleepAfterWallSec: number;
            /** Sleepafterbatterysec */
            sleepAfterBatterySec: number;
            /** Dimbeforesleep */
            dimBeforeSleep: boolean;
            /** Dimlevel */
            dimLevel: number;
            /** Ambientclock */
            ambientClock: boolean;
            /** Ambientminutes */
            ambientMinutes: number;
            nightDim: components["schemas"]["NightDim"];
        };
        /** Effect */
        Effect: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Animated */
            animated: boolean;
        };
        /** EffectsCapability */
        EffectsCapability: {
            /** List */
            list: components["schemas"]["Effect"][];
        };
        /** ElementLayer */
        ElementLayer: {
            /** Elementid */
            elementId: string;
            /** Overlays */
            overlays: (components["schemas"]["MaskOverlay"] | components["schemas"]["RadialOverlay"])[];
        };
        /** Group */
        Group: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Icon */
            icon: string;
            /** Deviceids */
            deviceIds: string[];
        };
        /** Health */
        Health: {
            /**
             * Status
             * @constant
             */
            status: "ok";
            /** Version */
            version: string;
            /** Contractversion */
            contractVersion: string;
            /**
             * Mode
             * @enum {string}
             */
            mode: "simulation" | "hardware";
        };
        /** Hotspot */
        Hotspot: {
            /** Id */
            id: string;
            /** Deviceid */
            deviceId: string;
            /** Elementid */
            elementId: string | null;
            /** X */
            x: number;
            /** Y */
            y: number;
            /**
             * Labelside
             * @enum {string}
             */
            labelSide: "auto" | "above" | "below" | "left" | "right";
        };
        /** Hub */
        Hub: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /**
             * Transport
             * @enum {string}
             */
            transport: "ir" | "ble" | "rf" | "wifi" | "wired";
            /** Online */
            online: boolean;
            /** Simulated */
            simulated: boolean;
            /** Note */
            note: string;
        };
        /** ImportRequest */
        ImportRequest: {
            /** Pin */
            pin: string;
            /** Config */
            config: {
                [key: string]: unknown;
            };
        };
        /** LightElement */
        LightElement: {
            /** Id */
            id: string;
            /** Deviceid */
            deviceId: string;
            /** Name */
            name: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "ceiling-fixture" | "strip" | "bar" | "picture-light" | "lamp" | "other";
            /** Placeholder */
            placeholder: boolean;
        };
        /** LogEntry */
        LogEntry: {
            /** Id */
            id: string;
            /** At */
            at: string;
            /**
             * Level
             * @enum {string}
             */
            level: "info" | "warn" | "error";
            /**
             * Category
             * @enum {string}
             */
            category: "command" | "scene" | "routine" | "system" | "drift" | "device" | "security";
            /** Message */
            message: string;
            /** Deviceid */
            deviceId: string | null;
        };
        /** ManualTrigger */
        ManualTrigger: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "manual";
        };
        /** MaskOverlay */
        MaskOverlay: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "mask";
            /** Id */
            id: string;
            /**
             * Src
             * @description Relative path inside the room package, or local:<id>. No URLs.
             */
            src: string;
            box: components["schemas"]["NormRect"];
            /** Weight */
            weight: number;
            /**
             * Surface
             * @enum {string}
             */
            surface: "ceiling" | "wall" | "floor" | "furniture" | "fixture" | "other";
            /** Placeholder */
            placeholder: boolean;
        };
        /** Model3d */
        Model3d: {
            /**
             * Src
             * @description Relative path inside the room package, or local:<id>. No URLs.
             */
            src: string;
            /**
             * Format
             * @enum {string}
             */
            format: "glb" | "gltf";
            /** Scaletometers */
            scaleToMeters: number;
            /** Cameras */
            cameras: components["schemas"]["Model3dCamera"][];
            /** Lightbindings */
            lightBindings: components["schemas"]["Model3dBinding"][];
        };
        /** Model3dBinding */
        Model3dBinding: {
            /** Elementid */
            elementId: string;
            /** Nodenames */
            nodeNames: string[];
        };
        /** Model3dCamera */
        Model3dCamera: {
            /** Viewpointid */
            viewpointId: string;
            /** Position */
            position: [
                number,
                number,
                number
            ];
            /** Target */
            target: [
                number,
                number,
                number
            ];
            /** Fovdeg */
            fovDeg: number;
        };
        /** NamedColor */
        NamedColor: {
            /** Name */
            name: string;
            rgb: components["schemas"]["Rgb"];
        };
        /** NightDim */
        NightDim: {
            /** Enabled */
            enabled: boolean;
            /** From */
            from: string;
            /** To */
            to: string;
            /** Level */
            level: number;
        };
        /** NormPoint */
        NormPoint: {
            /** X */
            x: number;
            /** Y */
            y: number;
        };
        /** NormRect */
        NormRect: {
            /** X */
            x: number;
            /** Y */
            y: number;
            /** W */
            w: number;
            /** H */
            h: number;
        };
        /** PendingCommand */
        PendingCommand: {
            /** Commandid */
            commandId: string;
            requested: components["schemas"]["StatePatch"];
            /**
             * Stage
             * @enum {string}
             */
            stage: "queued" | "sending" | "verifying";
            /** Since */
            since: string;
        };
        /** PinRequest */
        PinRequest: {
            /** Pin */
            pin: string;
        };
        /** PinResult */
        PinResult: {
            /** Ok */
            ok: boolean;
        };
        /** PowerCapability */
        PowerCapability: {
            /**
             * Mode
             * @enum {string}
             */
            mode: "discrete" | "toggle";
        };
        /** PowerStatus */
        PowerStatus: {
            /**
             * Provider
             * @enum {string}
             */
            provider: "wall" | "simulated_battery";
            /**
             * Source
             * @enum {string}
             */
            source: "wall" | "battery";
            /** Batterypercent */
            batteryPercent: number | null;
            /** Charging */
            charging: boolean;
            /** Minutesremaining */
            minutesRemaining: number | null;
        };
        /** RadialOverlay */
        RadialOverlay: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "radial";
            /** Id */
            id: string;
            /** Cx */
            cx: number;
            /** Cy */
            cy: number;
            /** Rx */
            rx: number;
            /** Ry */
            ry: number;
            /** Rotdeg */
            rotDeg: number;
            /**
             * Falloff
             * @enum {string}
             */
            falloff: "soft" | "medium" | "hard";
            /** Weight */
            weight: number;
            /**
             * Surface
             * @enum {string}
             */
            surface: "ceiling" | "wall" | "floor" | "furniture" | "fixture" | "other";
            /** Placeholder */
            placeholder: boolean;
        };
        /** Rgb */
        Rgb: {
            /** R */
            r: number;
            /** G */
            g: number;
            /** B */
            b: number;
        };
        /** RoomManifest */
        RoomManifest: {
            /**
             * Schema
             * @constant
             */
            schema: 2;
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Placeholder */
            placeholder: boolean;
            /** Defaultviewpointid */
            defaultViewpointId: string;
            /** Viewpoints */
            viewpoints: components["schemas"]["Viewpoint"][];
            /** Elements */
            elements: components["schemas"]["LightElement"][];
            model3d: components["schemas"]["Model3d"] | null;
            version: components["schemas"]["RoomVersion"];
        };
        /** RoomVersion */
        RoomVersion: {
            /** N */
            n: number;
            /** Savedat */
            savedAt: string;
            /** By */
            by: string;
        };
        /** RoomVersionInfo */
        RoomVersionInfo: {
            /** N */
            n: number;
            /** Savedat */
            savedAt: string;
            /** By */
            by: string;
        };
        /** Routine */
        Routine: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Enabled */
            enabled: boolean;
            /** Trigger */
            trigger: components["schemas"]["TimeTrigger"] | components["schemas"]["SunTrigger"] | components["schemas"]["SensorTrigger"] | components["schemas"]["ManualTrigger"];
            /** Conditions */
            conditions: (components["schemas"]["TimeWindowCondition"] | components["schemas"]["AnyLightOnCondition"] | components["schemas"]["TemperatureCondition"])[];
            /** Actions */
            actions: (components["schemas"]["SceneRoutineAction"] | components["schemas"]["DeviceRoutineAction"] | components["schemas"]["AllOffAction"] | components["schemas"]["AllOnAction"])[];
            options: components["schemas"]["RoutineOptions"];
            /** Createdat */
            createdAt: string;
            /** Updatedat */
            updatedAt: string;
        };
        /** RoutineOptions */
        RoutineOptions: {
            /** Catchupmin */
            catchUpMin: number;
            /** Skipnext */
            skipNext: boolean;
            /** Pauseduntil */
            pausedUntil: string | null;
        };
        /** RoutineRun */
        RoutineRun: {
            /** Id */
            id: string;
            /** Routineid */
            routineId: string;
            /** Routinename */
            routineName: string;
            /** At */
            at: string;
            /** Scheduledfor */
            scheduledFor: string | null;
            /**
             * Status
             * @enum {string}
             */
            status: "ran" | "skipped" | "missed" | "held" | "failed";
            /**
             * Trigger
             * @enum {string}
             */
            trigger: "schedule" | "sensor" | "manual" | "catch-up";
            /** Reason */
            reason: string | null;
        };
        /** Scene */
        Scene: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Icon */
            icon: string;
            /** Builtin */
            builtIn: boolean;
            /** Favorite */
            favorite: boolean;
            /** Actions */
            actions: components["schemas"]["SceneAction"][];
            /** Updatedat */
            updatedAt: string;
            /** Lastusedat */
            lastUsedAt: string | null;
        };
        /** SceneAction */
        SceneAction: {
            /** Deviceid */
            deviceId: string;
            patch: components["schemas"]["StatePatch"];
        };
        /** SceneActivation */
        SceneActivation: {
            /** Sceneid */
            sceneId: string;
            /** At */
            at: string;
            /**
             * Source
             * @enum {string}
             */
            source: "panel" | "phone" | "tablet" | "desktop" | "scene" | "routine" | "master" | "system";
            /** Results */
            results: components["schemas"]["SceneResult"][];
        };
        /** SceneResult */
        SceneResult: {
            /** Deviceid */
            deviceId: string;
            /** Commandid */
            commandId: string | null;
            /**
             * Outcome
             * @enum {string}
             */
            outcome: "sent" | "skipped" | "failed";
            /** Reason */
            reason: string | null;
        };
        /** SceneRoutineAction */
        SceneRoutineAction: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "scene";
            /** Sceneid */
            sceneId: string;
        };
        /** Sensor */
        Sensor: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Model */
            model: string;
            /** Hubid */
            hubId: string | null;
            /** Metrics */
            metrics: ("temperature" | "humidity")[];
            /** Online */
            online: boolean;
            /** Simulated */
            simulated: boolean;
        };
        /** SensorTrigger */
        SensorTrigger: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "sensor";
            /**
             * Metric
             * @enum {string}
             */
            metric: "temperature" | "humidity";
            /**
             * Op
             * @enum {string}
             */
            op: "above" | "below";
            /** Value */
            value: number;
        };
        /** SessionInfo */
        SessionInfo: {
            /** Id */
            id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "panel" | "personal";
            /** Createdat */
            createdAt: string;
            /** Lastseenat */
            lastSeenAt: string;
            /** Current */
            current: boolean;
        };
        /** Settings */
        Settings: {
            /** Homename */
            homeName: string;
            display: components["schemas"]["DisplaySettings"];
            units: components["schemas"]["Units"];
            /** Pinonpanel */
            pinOnPanel: boolean;
            sun: components["schemas"]["SunSettings"];
        };
        /** SetupData */
        SetupData: {
            /** Homename */
            homeName: string;
            /** Ownername */
            ownerName: string;
            /** Pin */
            pin: string;
            /**
             * Temperatureunit
             * @enum {string}
             */
            temperatureUnit: "C" | "F";
            /**
             * Clock
             * @enum {string}
             */
            clock: "12h" | "24h";
            /** Sleepafterwallsec */
            sleepAfterWallSec: number;
            /** Ambientclock */
            ambientClock: boolean;
        };
        /** SignInRequest */
        SignInRequest: {
            /** Pin */
            pin: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "panel" | "personal";
        };
        /** Snapshot */
        Snapshot: {
            /** Contractversion */
            contractVersion: string;
            /** Devices */
            devices: components["schemas"]["Device"][];
            /** States */
            states: components["schemas"]["DeviceState"][];
            /** Sensors */
            sensors: components["schemas"]["Sensor"][];
            /** Groups */
            groups: components["schemas"]["Group"][];
            /** Scenes */
            scenes: components["schemas"]["Scene"][];
            /** Routines */
            routines: components["schemas"]["Routine"][];
            room: components["schemas"]["RoomManifest"];
            settings: components["schemas"]["Settings"];
            system: components["schemas"]["SystemStatus"];
            climate: components["schemas"]["ClimateReading"] | null;
        };
        /** SourceRequest */
        SourceRequest: {
            /**
             * Source
             * @enum {string}
             */
            source: "panel" | "phone" | "tablet" | "desktop" | "scene" | "routine" | "master" | "system";
        };
        /**
         * StateCorrection
         * @description "Set state" for one-way devices: corrects what ROOM OS believes; sends nothing.
         */
        StateCorrection: {
            /** Power */
            power: boolean;
            /** Brightness */
            brightness?: number;
            color?: components["schemas"]["Rgb"];
            /** Colortemp */
            colorTemp?: number;
        };
        /** StateError */
        StateError: {
            /**
             * Code
             * @enum {string}
             */
            code: "offline" | "hub_offline" | "timeout" | "rejected" | "unsupported" | "invalid" | "state_unknown" | "not_found" | "forbidden" | "conflict" | "unauthenticated" | "rate_limited";
            /** Message */
            message: string;
            /** At */
            at: string;
        };
        /**
         * StatePatch
         * @description A requested change. Setting brightness, colour, white or an effect implies power on.
         */
        StatePatch: {
            /** Power */
            power?: boolean;
            /** Brightness */
            brightness?: number;
            color?: components["schemas"]["Rgb"];
            /** Colortemp */
            colorTemp?: number;
            /** Effect */
            effect?: string | null;
        };
        /** SunSettings */
        SunSettings: {
            /** Sunrise */
            sunrise: string;
            /** Sunset */
            sunset: string;
            /**
             * Source
             * @enum {string}
             */
            source: "simulated" | "location";
        };
        /** SunTrigger */
        SunTrigger: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "sun";
            /**
             * Event
             * @enum {string}
             */
            event: "sunrise" | "sunset";
            /** Offsetmin */
            offsetMin: number;
            /** Days */
            days: number[];
        };
        /** SystemStatus */
        SystemStatus: {
            /**
             * Mode
             * @enum {string}
             */
            mode: "simulation" | "hardware";
            /** Version */
            version: string;
            /** Contractversion */
            contractVersion: string;
            clock: components["schemas"]["ClockStatus"];
            power: components["schemas"]["PowerStatus"];
            /** Hubs */
            hubs: components["schemas"]["Hub"][];
            /** Setupcomplete */
            setupComplete: boolean;
            /** Pinset */
            pinSet: boolean;
            /** Routinesheld */
            routinesHeld: boolean;
            /** Startedat */
            startedAt: string;
        };
        /** TemperatureCondition */
        TemperatureCondition: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "temperature";
            /**
             * Op
             * @enum {string}
             */
            op: "above" | "below";
            /** Value */
            value: number;
        };
        /** TimeTrigger */
        TimeTrigger: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "time";
            /** Time */
            time: string;
            /** Days */
            days: number[];
        };
        /** TimeWindowCondition */
        TimeWindowCondition: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "timeWindow";
            /** From */
            from: string;
            /** To */
            to: string;
        };
        /** Units */
        Units: {
            /**
             * Temperature
             * @enum {string}
             */
            temperature: "C" | "F";
            /**
             * Clock
             * @enum {string}
             */
            clock: "12h" | "24h";
        };
        /** UpdateInfo */
        UpdateInfo: {
            /** Current */
            current: string;
            /** Available */
            available: string | null;
            /** Notes */
            notes: string;
            /** Simulated */
            simulated: boolean;
        };
        /** Variants */
        Variants: {
            night: components["schemas"]["AssetRef"];
            day?: components["schemas"]["AssetRef"];
        };
        /** Viewpoint */
        Viewpoint: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            artwork: components["schemas"]["Artwork"];
            /** Hotspots */
            hotspots: components["schemas"]["Hotspot"][];
            /** Layers */
            layers: components["schemas"]["ElementLayer"][];
        };
        /** ClimateEvent */
        ClimateEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "climate";
            reading: components["schemas"]["ClimateReading"] | null;
        };
        /** CommandEvent */
        CommandEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "command";
            result: components["schemas"]["CommandResult"];
        };
        /** CommandResult */
        CommandResult: {
            /** Commandid */
            commandId: string;
            /** Deviceid */
            deviceId: string;
            /**
             * Source
             * @enum {string}
             */
            source: "panel" | "phone" | "tablet" | "desktop" | "scene" | "routine" | "master" | "system";
            /**
             * Status
             * @enum {string}
             */
            status: "confirmed" | "assumed" | "failed" | "superseded";
            error: components["schemas"]["ApiErrorBody"] | null;
            /** Note */
            note: string | null;
            /** Latencyms */
            latencyMs: number;
            /** At */
            at: string;
        };
        /** DevicesEvent */
        DevicesEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "devices";
            /** Devices */
            devices: components["schemas"]["Device"][];
        };
        /** GroupsEvent */
        GroupsEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "groups";
            /** Groups */
            groups: components["schemas"]["Group"][];
        };
        /** LogEvent */
        LogEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "log";
            entry: components["schemas"]["LogEntry"];
        };
        /** RoomEvent */
        RoomEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "room";
            room: components["schemas"]["RoomManifest"];
        };
        /** RoutineRunEvent */
        RoutineRunEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "routine.run";
            run: components["schemas"]["RoutineRun"];
        };
        /** RoutinesEvent */
        RoutinesEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "routines";
            /** Routines */
            routines: components["schemas"]["Routine"][];
        };
        /** SceneActivatedEvent */
        SceneActivatedEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "scene.activated";
            activation: components["schemas"]["SceneActivation"];
        };
        /** ScenesEvent */
        ScenesEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "scenes";
            /** Scenes */
            scenes: components["schemas"]["Scene"][];
        };
        /** SensorsEvent */
        SensorsEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "sensors";
            /** Sensors */
            sensors: components["schemas"]["Sensor"][];
        };
        /** SettingsEvent */
        SettingsEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "settings";
            settings: components["schemas"]["Settings"];
        };
        /** StateEvent */
        StateEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "state";
            state: components["schemas"]["DeviceState"];
        };
        /** SystemEvent */
        SystemEvent: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "system";
            system: components["schemas"]["SystemStatus"];
        };
        ApiEvent: components["schemas"]["StateEvent"] | components["schemas"]["CommandEvent"] | components["schemas"]["DevicesEvent"] | components["schemas"]["SensorsEvent"] | components["schemas"]["GroupsEvent"] | components["schemas"]["ScenesEvent"] | components["schemas"]["SceneActivatedEvent"] | components["schemas"]["RoutinesEvent"] | components["schemas"]["RoutineRunEvent"] | components["schemas"]["RoomEvent"] | components["schemas"]["SettingsEvent"] | components["schemas"]["SystemEvent"] | components["schemas"]["ClimateEvent"] | components["schemas"]["LogEvent"];
        /**
         * WsSnapshotMessage
         * @description First message on every WebSocket connection: everything, as of event `seq`.
         */
        WsSnapshotMessage: {
            /**
             * Type
             * @constant
             */
            type: "snapshot";
            /** Seq */
            seq: number;
            /** Servertime */
            serverTime: number;
            snapshot: components["schemas"]["Snapshot"];
        };
        /**
         * WsEventMessage
         * @description Every later message: one event. `seq` rises by one each time; a gap means events were missed.
         */
        WsEventMessage: {
            /** Seq */
            seq: number;
            /** Event */
            event: components["schemas"]["StateEvent"] | components["schemas"]["CommandEvent"] | components["schemas"]["DevicesEvent"] | components["schemas"]["SensorsEvent"] | components["schemas"]["GroupsEvent"] | components["schemas"]["ScenesEvent"] | components["schemas"]["SceneActivatedEvent"] | components["schemas"]["RoutinesEvent"] | components["schemas"]["RoutineRunEvent"] | components["schemas"]["RoomEvent"] | components["schemas"]["SettingsEvent"] | components["schemas"]["SystemEvent"] | components["schemas"]["ClimateEvent"] | components["schemas"]["LogEvent"];
        };
        /** WsPong */
        WsPong: {
            /**
             * Type
             * @constant
             */
            type: "pong";
            /** Servertime */
            serverTime: number;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    health_api_v1_health_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Health"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    auth_status_api_v1_auth_status_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuthStatus"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    sign_in_api_v1_auth_session_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SignInRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuthStatus"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    sign_out_api_v1_auth_session_delete: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    list_sessions_api_v1_auth_sessions_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionInfo"][];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    sign_out_others_api_v1_auth_sessions_delete: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    change_pin_api_v1_auth_pin_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangePinRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    verify_pin_api_v1_auth_pin_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PinRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PinResult"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    lock_owner_api_v1_auth_lock_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    complete_setup_api_v1_setup_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetupData"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuthStatus"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    snapshot_api_v1_snapshot_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Snapshot"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    send_command_api_v1_commands_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CommandRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CommandAck"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    set_all_lights_api_v1_commands_all_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AllLightsRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CommandAck"][];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    correct_state_api_v1_devices__device_id__state_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                device_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StateCorrection"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DeviceState"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    update_device_api_v1_devices__device_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                device_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DeviceUpdate"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Device"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    save_group_api_v1_groups__group_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Group"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Group"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    delete_group_api_v1_groups__group_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    save_scene_api_v1_scenes__scene_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                scene_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Scene"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Scene"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    delete_scene_api_v1_scenes__scene_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                scene_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    activate_scene_api_v1_scenes__scene_id__activate_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                scene_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SourceRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SceneActivation"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    routine_runs_api_v1_routines_runs_get: {
        parameters: {
            query?: {
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoutineRun"][];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    save_routine_api_v1_routines__routine_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                routine_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Routine"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Routine"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    delete_routine_api_v1_routines__routine_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                routine_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    run_routine_api_v1_routines__routine_id__run_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                routine_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoutineRun"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    climate_history_api_v1_climate_history_get: {
        parameters: {
            query?: {
                hours?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClimateReading"][];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    save_room_api_v1_room_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RoomManifest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoomManifest"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    room_versions_api_v1_room_versions_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoomVersionInfo"][];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    restore_room_api_v1_room_versions__n__restore_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                n: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoomManifest"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    save_settings_api_v1_settings_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Settings"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Settings"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    set_clock_api_v1_system_clock_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ClockRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SystemStatus"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    system_log_api_v1_system_log_get: {
        parameters: {
            query?: {
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LogEntry"][];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    check_update_api_v1_system_update_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UpdateInfo"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    apply_update_api_v1_system_update_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PinRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UpdateInfo"];
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    restart_api_v1_system_restart_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PinRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    shutdown_api_v1_system_shutdown_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PinRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    reset_all_api_v1_system_reset_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PinRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    export_config_api_v1_config_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
    import_config_api_v1_config_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ImportRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Not signed in */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description PIN required, wrong or locked */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Invalid or unsupported request */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
            /** @description Too many requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorBody"];
                };
            };
        };
    };
}
