export function useLLM(): {
    status: import("vue").Ref<string, string>;
    messages: import("vue").Ref<{
        role: string;
        content: string;
    }[], {
        role: string;
        content: string;
    }[]>;
    isGenerating: import("vue").Ref<boolean, boolean>;
    loadModel: () => any;
    sendMessage: (prompt: any) => void;
};
