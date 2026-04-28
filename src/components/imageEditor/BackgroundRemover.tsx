import React, { useState, useRef, useCallback, useEffect } from 'react';

// 类型定义
interface BackgroundRemoverProps {
    onImageProcessed?: (resultUrl: string) => void;
    defaultBgColor?: string;
    className?: string;
    maxSize?: number; // 最大文件大小 (MB)
}

interface ProcessingState {
    isProcessing: boolean;
    error: string | null;
    originalImage: string | null;
    processedImage: string | null;
    fadeIn: boolean;
}

const BackgroundRemover: React.FC<BackgroundRemoverProps> = ({
                                                                 onImageProcessed,
                                                                 defaultBgColor = '#3498db',
                                                                 className = '',
                                                                 maxSize = 10
                                                             }) => {
    // 状态管理
    const [state, setState] = useState<ProcessingState>({
        isProcessing: false,
        error: null,
        originalImage: null,
        processedImage: null,
        fadeIn: false
    });

    const [backgroundColor, setBackgroundColor] = useState<string>(defaultBgColor);
    const [originalBgColor, setOriginalBgColor] = useState<string>('#00ff00'); // 默认绿色背景
    const [tolerance, setTolerance] = useState<number>(20);
    const [isDragging, setIsDragging] = useState<boolean>(false);

    // Refs - 确保所有ref都被正确初始化
    const fileInputRef = useRef<HTMLInputElement>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const originalImageRef = useRef<HTMLImageElement | null>(null);
    const processedImageRef = useRef<HTMLImageElement | null>(null);

    // 在组件挂载后创建canvas
    useEffect(() => {
        // 创建隐藏的canvas元素
        if (!canvasRef.current) {
            const canvas = document.createElement('canvas');
            canvas.style.display = 'none';
            document.body.appendChild(canvas);
            canvasRef.current = canvas;
        }

        return () => {
            if (canvasRef.current && document.body.contains(canvasRef.current)) {
                document.body.removeChild(canvasRef.current);
            }
        };
    }, []);

    // 预设背景色
    const bgPresets = [
        { name: '红色', value: '#ff0000', rgb: 'rgb(255,0,0)' },
        { name: '蓝色', value: '#3498db', rgb: 'rgb(52,152,219)' },
        { name: '白色', value: '#ffffff', rgb: 'rgb(255,255,255)' },
        { name: '浅蓝色', value: '#87ceeb', rgb: 'rgb(135,206,235)' },
        { name: '灰色', value: '#808080', rgb: 'rgb(128,128,128)' },
        { name: '粉色', value: '#ff69b4', rgb: 'rgb(255,105,180)' },
        { name: '浅绿色', value: '#90ee90', rgb: 'rgb(144,238,144)' },
        { name: '紫色', value: '#9370db', rgb: 'rgb(147,112,219)' }
    ];

    // 颜色格式转换
    const hexToRgb = (hex: string): { r: number; g: number; b: number } | null => {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16)
        } : null;
    };

    // RGB转Hex
    const rgbToHex = (r: number, g: number, b: number): string => {
        return '#' + [r, g, b].map(x => {
            const hex = x.toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        }).join('');
    };

    // 颜色相似度计算
    const isColorSimilar = (c1: { r: number; g: number; b: number }, c2: { r: number; g: number; b: number }, tolerance: number): boolean => {
        const diffR = Math.abs(c1.r - c2.r);
        const diffG = Math.abs(c1.g - c2.g);
        const diffB = Math.abs(c1.b - c2.b);
        return diffR <= tolerance && diffG <= tolerance && diffB <= tolerance;
    };

    // 替换背景颜色 - 修复版本
    const replaceBackground = useCallback((
        imageElement: HTMLImageElement,
        targetColor: string,
        replaceColor: string,
        toleranceValue: number
    ): Promise<string> => {
        return new Promise((resolve, reject) => {
            try {
                // 确保canvas存在
                let canvas = canvasRef.current;
                if (!canvas) {
                    canvas = document.createElement('canvas');
                    canvas.style.display = 'none';
                    document.body.appendChild(canvas);
                    canvasRef.current = canvas;
                }

                const ctx = canvas.getContext('2d', { willReadFrequently: false });
                if (!ctx) {
                    reject(new Error('无法获取Canvas上下文'));
                    return;
                }

                // 设置画布尺寸
                canvas.width = imageElement.width;
                canvas.height = imageElement.height;

                // 绘制原始图像
                ctx.drawImage(imageElement, 0, 0, canvas.width, canvas.height);

                // 获取图像数据
                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const data = imageData.data;

                // 转换颜色格式
                const targetRgb = hexToRgb(targetColor);
                const replaceRgb = hexToRgb(replaceColor);

                if (!targetRgb || !replaceRgb) {
                    reject(new Error('无效的颜色格式'));
                    return;
                }

                // 遍历像素并替换颜色
                for (let i = 0; i < data.length; i += 4) {
                    const pixel = { r: data[i], g: data[i + 1], b: data[i + 2] };

                    if (isColorSimilar(pixel, targetRgb, toleranceValue)) {
                        data[i] = replaceRgb.r;     // R
                        data[i + 1] = replaceRgb.g; // G
                        data[i + 2] = replaceRgb.b; // B
                    }
                }

                // 写回图像数据
                ctx.putImageData(imageData, 0, 0);

                // 转换为图片URL
                const resultUrl = canvas.toDataURL('image/png');
                resolve(resultUrl);
            } catch (err) {
                reject(err);
            }
        });
    }, []);

    // 处理图像换底
    const processImage = useCallback(async () => {
        if (!state.originalImage) {
            setState(prev => ({ ...prev, error: '请先上传图片', isProcessing: false }));
            return;
        }

        setState(prev => ({ ...prev, isProcessing: true, error: null, fadeIn: false }));

        try {
            // 重新加载图片确保完整
            const img = new Image();
            img.crossOrigin = 'anonymous';

            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = () => reject(new Error('图片加载失败'));
                img.src = state.originalImage!;
            });

            const resultUrl = await replaceBackground(img, originalBgColor, backgroundColor, tolerance);

            setState(prev => ({
                ...prev,
                processedImage: resultUrl,
                isProcessing: false,
                fadeIn: true
            }));

            onImageProcessed?.(resultUrl);

            // 重置fadeIn动画
            setTimeout(() => {
                setState(prev => ({ ...prev, fadeIn: false }));
            }, 500);
        } catch (err) {
            console.error('处理图片错误:', err);
            setState(prev => ({
                ...prev,
                error: err instanceof Error ? err.message : '处理图片失败',
                isProcessing: false
            }));
        }
    }, [state.originalImage, originalBgColor, backgroundColor, tolerance, replaceBackground, onImageProcessed]);

    // 监听参数变化，自动重新处理
    useEffect(() => {
        if (state.originalImage && !state.isProcessing) {
            const timer = setTimeout(() => {
                processImage();
            }, 300);
            return () => clearTimeout(timer);
        }
    }, [backgroundColor, originalBgColor, tolerance, state.originalImage, processImage, state.isProcessing]);

    // 处理文件上传
    const handleFileUpload = useCallback((file: File) => {
        // 验证文件类型
        if (!file.type.startsWith('image/')) {
            setState(prev => ({ ...prev, error: '请上传图片文件' }));
            return;
        }

        // 验证文件大小
        if (file.size > maxSize * 1024 * 1024) {
            setState(prev => ({ ...prev, error: `图片大小不能超过${maxSize}MB` }));
            return;
        }

        setState(prev => ({ ...prev, error: null, isProcessing: true }));

        const reader = new FileReader();
        reader.onload = (e) => {
            const url = e.target?.result as string;
            setState(prev => ({
                ...prev,
                originalImage: url,
                processedImage: null
            }));
        };
        reader.onerror = () => {
            setState(prev => ({ ...prev, error: '图片读取失败', isProcessing: false }));
        };
        reader.readAsDataURL(file);
    }, [maxSize]);

    // 处理拖拽上传
    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    }, []);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);

        const file = e.dataTransfer.files[0];
        if (file) {
            handleFileUpload(file);
        }
    }, [handleFileUpload]);

    // 下载处理后的图片
    const handleDownload = useCallback(() => {
        if (!state.processedImage) return;

        const link = document.createElement('a');
        link.download = 'processed-image.png';
        link.href = state.processedImage;
        link.click();
    }, [state.processedImage]);

    // 重置所有状态
    const handleReset = useCallback(() => {
        setState({
            isProcessing: false,
            error: null,
            originalImage: null,
            processedImage: null,
            fadeIn: false
        });
        setBackgroundColor(defaultBgColor);
        setOriginalBgColor('#00ff00');
        setTolerance(20);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    }, [defaultBgColor]);

    // 提取图片主色（用于自动检测背景色）
    const extractDominantColor = useCallback((imageUrl: string) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            ctx.drawImage(img, 0, 0);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;

            // 简单采样边缘像素来获取背景色
            const edgePixels: { r: number; g: number; b: number }[] = [];
            const width = canvas.width;
            const height = canvas.height;

            // 采样四个角的像素
            const corners = [
                { x: 0, y: 0 },
                { x: width - 1, y: 0 },
                { x: 0, y: height - 1 },
                { x: width - 1, y: height - 1 }
            ];

            corners.forEach(corner => {
                const index = (corner.y * width + corner.x) * 4;
                edgePixels.push({
                    r: data[index],
                    g: data[index + 1],
                    b: data[index + 2]
                });
            });

            // 计算平均颜色
            const avgR = edgePixels.reduce((sum, p) => sum + p.r, 0) / edgePixels.length;
            const avgG = edgePixels.reduce((sum, p) => sum + p.g, 0) / edgePixels.length;
            const avgB = edgePixels.reduce((sum, p) => sum + p.b, 0) / edgePixels.length;

            const detectedColor = rgbToHex(Math.round(avgR), Math.round(avgG), Math.round(avgB));
            setOriginalBgColor(detectedColor);
        };
        img.src = imageUrl;
    }, []);

    // 加载图片后自动检测背景色
    useEffect(() => {
        if (state.originalImage) {
            extractDominantColor(state.originalImage);
        }
    }, [state.originalImage, extractDominantColor]);

    return (
        <div className={`background-remover ${className}`} style={styles.container}>
            <div style={styles.card}>
                {/* 标题 */}
                <div style={styles.header}>
                    <h2 style={styles.title}>🎨 智能换底色工具</h2>
                    <p style={styles.subtitle}>上传图片，一键替换背景颜色</p>
                </div>

                {/* 上传区域 */}
                <div
                    style={{
                        ...styles.uploadArea,
                        ...(isDragging ? styles.uploadAreaDragging : {}),
                        ...(state.originalImage ? styles.uploadAreaHidden : {})
                    }}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
                        style={styles.hiddenInput}
                    />
                    <div style={styles.uploadIcon}>📸</div>
                    <p style={styles.uploadText}>点击或拖拽图片到此处上传</p>
                    <p style={styles.uploadHint}>支持 JPG、PNG 格式，最大 {maxSize}MB</p>
                </div>

                {/* 图片处理区域 */}
                {state.originalImage && (
                    <div style={styles.imageSection}>
                        {/* 控制面板 */}
                        <div style={styles.controlPanel}>
                            <div style={styles.controlGroup}>
                                <label style={styles.label}>原始背景色</label>
                                <div style={styles.colorControl}>
                                    <input
                                        type="color"
                                        value={originalBgColor}
                                        onChange={(e) => setOriginalBgColor(e.target.value)}
                                        style={styles.colorPicker}
                                    />
                                    <input
                                        type="text"
                                        value={originalBgColor}
                                        onChange={(e) => setOriginalBgColor(e.target.value)}
                                        style={styles.colorInput}
                                        placeholder="#000000"
                                    />
                                </div>
                                <p style={styles.hintText}>选择图片中需要替换的背景色</p>
                            </div>

                            <div style={styles.controlGroup}>
                                <label style={styles.label}>目标背景色</label>
                                <div style={styles.colorControl}>
                                    <input
                                        type="color"
                                        value={backgroundColor}
                                        onChange={(e) => setBackgroundColor(e.target.value)}
                                        style={styles.colorPicker}
                                    />
                                    <input
                                        type="text"
                                        value={backgroundColor}
                                        onChange={(e) => setBackgroundColor(e.target.value)}
                                        style={styles.colorInput}
                                        placeholder="#000000"
                                    />
                                </div>
                            </div>

                            <div style={styles.controlGroup}>
                                <label style={styles.label}>
                                    颜色容差: {tolerance}
                                    <span style={styles.toleranceHint}> (值越大，替换范围越广)</span>
                                </label>
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    value={tolerance}
                                    onChange={(e) => setTolerance(Number(e.target.value))}
                                    style={styles.slider}
                                />
                                <div style={styles.toleranceMarks}>
                                    <span>精确</span>
                                    <span>宽松</span>
                                </div>
                            </div>

                            {/* 预设颜色 */}
                            <div style={styles.controlGroup}>
                                <label style={styles.label}>预设背景色</label>
                                <div style={styles.presetColors}>
                                    {bgPresets.map((color) => (
                                        <button
                                            key={color.value}
                                            onClick={() => setBackgroundColor(color.value)}
                                            style={{
                                                ...styles.presetButton,
                                                backgroundColor: color.value,
                                                border: backgroundColor === color.value ? '3px solid #2196f3' : '1px solid #ddd',
                                                transform: backgroundColor === color.value ? 'scale(1.05)' : 'scale(1)'
                                            }}
                                            title={color.name}
                                        >
                                            <span style={styles.presetName}>{color.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* 操作按钮 */}
                            <div style={styles.buttonGroup}>
                                <button onClick={handleReset} style={styles.resetButton}>
                                    🔄 重新上传
                                </button>
                            </div>
                        </div>

                        {/* 图片对比区域 */}
                        <div style={styles.imageComparison}>
                            <div style={styles.imageCard}>
                                <h3 style={styles.imageTitle}>原始图片</h3>
                                <div style={styles.imageContainer}>
                                    <img
                                        ref={originalImageRef}
                                        src={state.originalImage}
                                        alt="Original"
                                        style={styles.image}
                                    />
                                </div>
                            </div>

                            <div style={styles.imageCard}>
                                <h3 style={styles.imageTitle}>
                                    处理后图片
                                    {state.isProcessing && <span style={styles.processingBadge}>处理中...</span>}
                                </h3>
                                <div
                                    style={{
                                        ...styles.imageContainer,
                                        ...(state.fadeIn ? styles.imageContainerFadeIn : {})
                                    }}
                                >
                                    {state.isProcessing ? (
                                        <div style={styles.loadingContainer}>
                                            <div style={styles.spinner}></div>
                                            <p>正在处理图片...</p>
                                        </div>
                                    ) : state.processedImage ? (
                                        <img
                                            ref={processedImageRef}
                                            src={state.processedImage}
                                            alt="Processed"
                                            style={styles.image}
                                        />
                                    ) : (
                                        <div style={styles.loadingContainer}>
                                            <p>点击"开始处理"按钮</p>
                                        </div>
                                    )}
                                </div>
                                {state.processedImage && (
                                    <button onClick={handleDownload} style={styles.downloadButton}>
                                        💾 下载图片
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* 错误提示 */}
                        {state.error && (
                            <div style={styles.errorMessage}>
                                <span>⚠️</span> {state.error}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

// 样式定义
const styles: { [key: string]: React.CSSProperties } = {
    container: {
        width: '100%',
        maxWidth: '1400px',
        margin: '0 auto',
        padding: '20px',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    },
    card: {
        backgroundColor: '#fff',
        borderRadius: '16px',
        boxShadow: '0 10px 40px rgba(0,0,0,0.1)',
        overflow: 'hidden',
    },
    header: {
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        padding: '30px',
        textAlign: 'center',
        color: '#fff',
    },
    title: {
        margin: 0,
        fontSize: '28px',
        fontWeight: 'bold',
    },
    subtitle: {
        margin: '10px 0 0',
        opacity: 0.9,
        fontSize: '14px',
    },
    uploadArea: {
        margin: '40px',
        padding: '60px',
        border: '2px dashed #ddd',
        borderRadius: '12px',
        textAlign: 'center',
        cursor: 'pointer',
        transition: 'all 0.3s',
        backgroundColor: '#fafafa',
    },
    uploadAreaDragging: {
        borderColor: '#667eea',
        backgroundColor: '#f0f0ff',
        transform: 'scale(1.02)',
    },
    uploadAreaHidden: {
        display: 'none',
    },
    hiddenInput: {
        display: 'none',
    },
    uploadIcon: {
        fontSize: '48px',
        marginBottom: '16px',
    },
    uploadText: {
        fontSize: '18px',
        margin: 0,
        color: '#666',
    },
    uploadHint: {
        fontSize: '12px',
        color: '#999',
        marginTop: '8px',
    },
    imageSection: {
        padding: '30px',
    },
    controlPanel: {
        backgroundColor: '#f8f9fa',
        borderRadius: '12px',
        padding: '20px',
        marginBottom: '30px',
    },
    controlGroup: {
        marginBottom: '20px',
    },
    label: {
        display: 'block',
        fontWeight: '600',
        marginBottom: '10px',
        color: '#333',
        fontSize: '14px',
    },
    colorControl: {
        display: 'flex',
        gap: '10px',
        alignItems: 'center',
    },
    colorPicker: {
        width: '50px',
        height: '50px',
        border: '2px solid #ddd',
        borderRadius: '8px',
        cursor: 'pointer',
    },
    colorInput: {
        flex: 1,
        padding: '10px',
        border: '1px solid #ddd',
        borderRadius: '6px',
        fontSize: '14px',
    },
    toleranceHint: {
        fontSize: '12px',
        color: '#666',
        fontWeight: 'normal',
    },
    slider: {
        width: '100%',
        height: '6px',
        borderRadius: '3px',
        background: 'linear-gradient(90deg, #4caf50, #ff9800)',
        outline: 'none',
        cursor: 'pointer',
    },
    toleranceMarks: {
        display: 'flex',
        justifyContent: 'space-between',
        marginTop: '5px',
        fontSize: '11px',
        color: '#999',
    },
    presetColors: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
        gap: '10px',
    },
    presetButton: {
        padding: '8px',
        borderRadius: '8px',
        cursor: 'pointer',
        transition: 'all 0.2s',
        border: '1px solid #ddd',
        backgroundColor: '#fff',
    },
    presetName: {
        fontSize: '12px',
        color: '#333',
    },
    buttonGroup: {
        display: 'flex',
        gap: '10px',
        marginTop: '20px',
    },
    resetButton: {
        padding: '10px 20px',
        backgroundColor: '#6c757d',
        color: '#fff',
        border: 'none',
        borderRadius: '6px',
        cursor: 'pointer',
        fontSize: '14px',
    },
    imageComparison: {
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '30px',
    },
    imageCard: {
        textAlign: 'center',
    },
    imageTitle: {
        fontSize: '18px',
        fontWeight: '600',
        marginBottom: '15px',
        color: '#333',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px',
    },
    processingBadge: {
        fontSize: '12px',
        backgroundColor: '#ffc107',
        color: '#333',
        padding: '2px 8px',
        borderRadius: '12px',
    },
    imageContainer: {
        backgroundColor: '#f5f5f5',
        borderRadius: '12px',
        overflow: 'hidden',
        aspectRatio: '1',
        marginBottom: '15px',
        transition: 'opacity 0.5s ease-in-out',
    },
    imageContainerFadeIn: {
        animation: 'fadeIn 0.5s ease-in-out',
    },
    image: {
        width: '100%',
        height: '100%',
        objectFit: 'contain',
    },
    loadingContainer: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        color: '#999',
    },
    spinner: {
        width: '40px',
        height: '40px',
        border: '4px solid #f3f3f3',
        borderTop: '4px solid #667eea',
        borderRadius: '50%',
        animation: 'spin 1s linear infinite',
        marginBottom: '10px',
    },
    downloadButton: {
        padding: '10px 20px',
        backgroundColor: '#28a745',
        color: '#fff',
        border: 'none',
        borderRadius: '6px',
        cursor: 'pointer',
        fontSize: '14px',
        fontWeight: '600',
        transition: 'all 0.3s',
    },
    errorMessage: {
        marginTop: '20px',
        padding: '12px',
        backgroundColor: '#f8d7da',
        border: '1px solid #f5c6cb',
        borderRadius: '6px',
        color: '#721c24',
        fontSize: '14px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
    },
    hintText: {
        fontSize: '11px',
        color: '#999',
        marginTop: '5px',
    },
};

// 添加动画
if (typeof document !== 'undefined') {
    const styleSheet = document.createElement('style');
    styleSheet.textContent = `
    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes fadeIn {
      from { opacity: 0; transform: scale(0.95); }
      to { opacity: 1; transform: scale(1); }
    }
  `;
    document.head.appendChild(styleSheet);
}

export default BackgroundRemover;
