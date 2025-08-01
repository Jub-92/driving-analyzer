import React, { useState, useEffect } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';
import { Upload, FileText, TrendingUp, AlertTriangle, CheckCircle, Activity } from 'lucide-react';
import Papa from 'papaparse';
import './App.css';

// Chart.js 등록
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend
);

const DrivingAnalyzer = () => {
  const [csvData, setCsvData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [analysisResults, setAnalysisResults] = useState(null);
  const [selectedMetric, setSelectedMetric] = useState('speed');
  const [fileName, setFileName] = useState('');

  // 파일 업로드 핸들러
  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file && file.type === 'text/csv') {
      setFileName(file.name);
      const reader = new FileReader();
      reader.onload = (e) => {
        const csvContent = e.target.result;
        analyzeData(csvContent);
      };
      reader.readAsText(file);
    } else {
      alert('CSV 파일을 선택해주세요.');
    }
  };

  // 데이터 분석 함수
  const analyzeData = (csvContent) => {
    setLoading(true);
    
    try {
      const parsed = Papa.parse(csvContent, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true
      });

      setCsvData(parsed.data);
      analyzeDriverPerformance(parsed.data);
    } catch (error) {
      console.error('데이터 파싱 오류:', error);
      alert('CSV 파일 분석 중 오류가 발생했습니다.');
    }
    
    setLoading(false);
  };

  // 운전 성능 분석
  const analyzeDriverPerformance = (data) => {
    // 운전자 차량 데이터 필터링
    let driverData = data.filter(row => row.type === 'uv' && row.speedInKmPerHour != null);
    
    if (driverData.length === 0) {
      // uv 타입이 없으면 SUV 모델 차량 사용
      driverData = data.filter(row => 
        row.type === 'so' && 
        row.model && 
        row.model.includes('SUV') &&
        row.speedInKmPerHour != null
      );
    }

    if (driverData.length === 0) {
      alert('분석 가능한 운전자 데이터를 찾을 수 없습니다.');
      return;
    }

    // 표준편차 계산 함수
    const calculateStandardDeviation = (values) => {
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      const squareDiffs = values.map(value => Math.pow(value - avg, 2));
      const avgSquareDiff = squareDiffs.reduce((a, b) => a + b, 0) / squareDiffs.length;
      return Math.sqrt(avgSquareDiff);
    };

    // 기본 통계 계산
    const speeds = driverData.map(row => row.speedInKmPerHour).filter(s => s != null);
    const laneOffsets = driverData.map(row => row.offsetFromLaneCenter).filter(o => o != null);
    const steeringInputs = driverData.map(row => Math.abs(row.steering || 0));
    const brakeInputs = driverData.map(row => row.brake || 0);
    const throttleInputs = driverData.map(row => row.throttle || 0);

    // 분석 결과 계산
    const avgSpeed = speeds.reduce((a, b) => a + b, 0) / speeds.length;
    const maxSpeed = Math.max(...speeds);
    const speedViolations = driverData.filter(row => row.speedOver === true).length;
    const speedVariability = calculateStandardDeviation(speeds);

    const avgLaneOffset = Math.abs(laneOffsets.reduce((a, b) => a + b, 0) / laneOffsets.length);
    const maxLaneOffset = Math.max(...laneOffsets.map(Math.abs));
    const laneDeviationCount = laneOffsets.filter(offset => Math.abs(offset) > 0.5).length;

    const avgSteering = steeringInputs.reduce((a, b) => a + b, 0) / steeringInputs.length;
    const steeringVariability = calculateStandardDeviation(steeringInputs);

    const avgBraking = brakeInputs.reduce((a, b) => a + b, 0) / brakeInputs.length;
    const hardBrakingCount = brakeInputs.filter(brake => brake > 0.7).length;

    const followingDistances = driverData
      .map(row => row.distanceToFrontVehicle)
      .filter(d => d != null && d < 200);
    
    const avgFollowingDistance = followingDistances.length > 0 ? 
      followingDistances.reduce((a, b) => a + b, 0) / followingDistances.length : 0;
    
    const dangerousFollowingCount = followingDistances.filter(d => d < 10).length;

    // 시간별 데이터 (차트용) - 샘플링하여 성능 개선
    const samplingRate = Math.max(1, Math.floor(driverData.length / 100));
    const timeSeriesData = driverData
      .filter((_, index) => index % samplingRate === 0)
      .map(row => ({
        time: Math.round(row.time),
        speed: row.speedInKmPerHour,
        laneOffset: Math.abs(row.offsetFromLaneCenter || 0),
        steering: Math.abs(row.steering || 0),
        brake: row.brake || 0,
        throttle: row.throttle || 0,
        followingDistance: row.distanceToFrontVehicle > 200 ? null : row.distanceToFrontVehicle
      }));

    // 점수 계산
    const speedScore = Math.max(0, 100 - (speedViolations / driverData.length * 100) * 10 - speedVariability);
    const laneKeepingScore = Math.max(0, 100 - avgLaneOffset * 20 - (laneDeviationCount / driverData.length * 100) * 5);
    const steeringStabilityScore = Math.max(0, 100 - steeringVariability * 50);
    const brakingScore = Math.max(0, 100 - hardBrakingCount / driverData.length * 100 * 20);
    const followingDistanceScore = dangerousFollowingCount === 0 ? 100 : Math.max(0, 100 - dangerousFollowingCount / followingDistances.length * 100 * 10);

    const overallScore = (speedScore + laneKeepingScore + steeringStabilityScore + brakingScore + followingDistanceScore) / 5;

    setAnalysisResults({
      basic: {
        totalTime: Math.max(...driverData.map(r => r.time)),
        totalDistance: Math.max(...driverData.map(r => r.distanceTravelled || 0)),
        avgSpeed,
        maxSpeed,
        speedViolations,
        speedVariability
      },
      laneKeeping: {
        avgLaneOffset,
        maxLaneOffset,
        laneDeviationCount,
        laneDeviationRate: (laneDeviationCount / driverData.length * 100)
      },
      steering: {
        avgSteering,
        steeringVariability
      },
      braking: {
        avgBraking,
        hardBrakingCount,
        hardBrakingRate: (hardBrakingCount / driverData.length * 100)
      },
      following: {
        avgFollowingDistance,
        dangerousFollowingCount,
        dangerousFollowingRate: followingDistances.length > 0 ? (dangerousFollowingCount / followingDistances.length * 100) : 0
      },
      scores: {
        speed: Math.round(speedScore),
        laneKeeping: Math.round(laneKeepingScore),
        steeringStability: Math.round(steeringStabilityScore),
        braking: Math.round(brakingScore),
        followingDistance: Math.round(followingDistanceScore),
        overall: Math.round(overallScore)
      },
      timeSeriesData,
      rawDataLength: driverData.length
    });
  };

  // 점수 색상
  const getScoreColor = (score) => {
    if (score >= 80) return '#22c55e';
    if (score >= 60) return '#eab308';
    return '#ef4444';
  };

  // 등급
  const getGrade = (score) => {
    if (score >= 90) return 'A+';
    if (score >= 80) return 'A';
    if (score >= 70) return 'B';
    if (score >= 60) return 'C';
    return 'D';
  };

  const metricOptions = [
    { value: 'speed', label: '속도', unit: 'km/h' },
    { value: 'laneOffset', label: '차선 이탈', unit: 'm' },
    { value: 'steering', label: '조향 입력', unit: 'ratio' },
    { value: 'brake', label: '브레이크', unit: 'ratio' },
    { value: 'throttle', label: '가속', unit: 'ratio' },
    { value: 'followingDistance', label: '차간거리', unit: 'm' }
  ];

  // Chart.js 데이터 생성
  const createLineChartData = () => {
    if (!analysisResults) return null;

    return {
      labels: analysisResults.timeSeriesData.map(d => d.time),
      datasets: [
        {
          label: metricOptions.find(o => o.value === selectedMetric)?.label,
          data: analysisResults.timeSeriesData.map(d => d[selectedMetric]),
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1
        }
      ]
    };
  };

  const createBarChartData = () => {
    if (!analysisResults) return null;

    const scoreData = [
      { name: '속도 준수', score: analysisResults.scores.speed },
      { name: '차선 유지', score: analysisResults.scores.laneKeeping },
      { name: '조향 안정성', score: analysisResults.scores.steeringStability },
      { name: '브레이킹', score: analysisResults.scores.braking },
      { name: '차간거리', score: analysisResults.scores.followingDistance }
    ];

    return {
      labels: scoreData.map(d => d.name),
      datasets: [
        {
          label: '점수',
          data: scoreData.map(d => d.score),
          backgroundColor: scoreData.map(d => getScoreColor(d.score)),
          borderColor: scoreData.map(d => getScoreColor(d.score)),
          borderWidth: 1
        }
      ]
    };
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
      },
    },
    scales: {
      y: {
        beginAtZero: true,
      },
    },
  };

  const barChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
      },
    },
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="text-center">
          <Activity className="animate-spin h-12 w-12 text-blue-600 mx-auto mb-4" />
          <p className="text-lg text-gray-600">데이터를 분석하고 있습니다...</p>
        </div>
      </div>
    );
  }

  if (!analysisResults) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">UC-win/Road 운전능력 분석기</h1>
            <p className="text-gray-600">CSV 파일을 업로드하여 운전 능력을 분석해보세요</p>
          </div>

          <div className="bg-white rounded-lg shadow-lg p-8">
            <div className="text-center">
              <Upload className="h-16 w-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-800 mb-4">CSV 파일 업로드</h3>
              
              <label className="file-input block cursor-pointer">
                <input 
                  type="file" 
                  accept=".csv" 
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 hover:border-blue-500 hover:bg-blue-50 transition-colors">
                  <div className="text-blue-600 font-medium text-lg">
                    클릭하여 UC-win/Road 로그 CSV 파일을 선택하세요
                  </div>
                  <div className="text-sm text-gray-500 mt-2">
                    지원 형식: .csv
                  </div>
                </div>
              </label>

              <div className="mt-6 text-left">
                <h4 className="font-semibold text-gray-700 mb-2">분석 가능한 데이터:</h4>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>속도 및 속도 준수율</li>
                  <li>차선 유지 능력</li>
                  <li>조향 안정성</li>
                  <li>브레이킹 패턴</li>
                  <li>차간거리 유지</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const scoreData = [
    { name: '속도 준수', score: analysisResults.scores.speed },
    { name: '차선 유지', score: analysisResults.scores.laneKeeping },
    { name: '조향 안정성', score: analysisResults.scores.steeringStability },
    { name: '브레이킹', score: analysisResults.scores.braking },
    { name: '차간거리', score: analysisResults.scores.followingDistance }
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* 헤더 */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">UC-win/Road 운전능력 분석 결과</h1>
          <p className="text-gray-600">파일: {fileName}</p>
          <button 
            onClick={() => {
              setAnalysisResults(null);
              setCsvData(null);
              setFileName('');
            }}
            className="mt-2 px-4 py-2 text-blue-600 hover:text-blue-800 underline"
          >
            다른 파일 분석하기
          </button>
        </div>

        {/* 종합 점수 */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-bold text-gray-800">종합 운전 점수</h2>
            <div className="flex items-center space-x-2">
              <span className="text-4xl font-bold" style={{ color: getScoreColor(analysisResults.scores.overall) }}>
                {analysisResults.scores.overall}
              </span>
              <span className="text-lg text-gray-600">/ 100</span>
              <span className="text-2xl font-bold text-gray-800 ml-4">
                {getGrade(analysisResults.scores.overall)}
              </span>
            </div>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {scoreData.map((item, index) => (
              <div key={index} className="text-center p-4 bg-gray-50 rounded-lg">
                <div className="text-2xl font-bold mb-1" style={{ color: getScoreColor(item.score) }}>
                  {item.score}
                </div>
                <div className="text-sm text-gray-600">{item.name}</div>
              </div>
            ))}
          </div>
        </div>

        {/* 기본 정보 */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <Activity className="h-8 w-8 text-blue-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">총 운전 시간</p>
                <p className="text-2xl font-bold text-gray-900">{Math.round(analysisResults.basic.totalTime)}초</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <TrendingUp className="h-8 w-8 text-green-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">평균 속도</p>
                <p className="text-2xl font-bold text-gray-900">{analysisResults.basic.avgSpeed.toFixed(1)} km/h</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <AlertTriangle className="h-8 w-8 text-yellow-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">속도 위반</p>
                <p className="text-2xl font-bold text-gray-900">{analysisResults.basic.speedViolations}회</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <CheckCircle className="h-8 w-8 text-purple-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">데이터 포인트</p>
                <p className="text-2xl font-bold text-gray-900">{analysisResults.rawDataLength.toLocaleString()}</p>
              </div>
            </div>
          </div>
        </div>

        {/* 차트 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="mb-4">
              <h3 className="text-lg font-semibold text-gray-800 mb-2">운전 패턴 분석</h3>
              <select 
                value={selectedMetric} 
                onChange={(e) => setSelectedMetric(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {metricOptions.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label} ({option.unit})
                  </option>
                ))}
              </select>
            </div>
            <div style={{ height: '300px' }}>
              <Line data={createLineChartData()} options={chartOptions} />
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">세부 평가 점수</h3>
            <div style={{ height: '300px' }}>
              <Bar data={createBarChartData()} options={barChartOptions} />
            </div>
          </div>
        </div>

        {/* 상세 분석 결과 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">차선 유지 분석</h3>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-gray-600">평균 차선 이탈:</span>
                <span className="font-semibold">{analysisResults.laneKeeping.avgLaneOffset.toFixed(3)}m</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">차선 이탈률:</span>
                <span className="font-semibold">{analysisResults.laneKeeping.laneDeviationRate.toFixed(2)}%</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">브레이킹 분석</h3>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-gray-600">급제동 횟수:</span>
                <span className="font-semibold">{analysisResults.braking.hardBrakingCount}회</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">급제동률:</span>
                <span className="font-semibold">{analysisResults.braking.hardBrakingRate.toFixed(2)}%</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">차간거리 분석</h3>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-gray-600">평균 차간거리:</span>
                <span className="font-semibold">{analysisResults.following.avgFollowingDistance.toFixed(1)}m</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">위험 차간거리율:</span>
                <span className="font-semibold">{analysisResults.following.dangerousFollowingRate.toFixed(2)}%</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">조향 안정성 분석</h3>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-gray-600">평균 조향 입력:</span>
                <span className="font-semibold">{(analysisResults.steering.avgSteering * 100).toFixed(2)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">조향 안정성 점수:</span>
                <span className="font-semibold" style={{ color: getScoreColor(analysisResults.scores.steeringStability) }}>
                  {analysisResults.scores.steeringStability}/100
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 개선 제안 */}
        <div className="bg-white rounded-lg shadow p-6 mb-8">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">운전 개선 제안사항</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="font-semibold text-gray-700 mb-2">강점</h4>
              <ul className="space-y-1 text-green-600">
                {analysisResults.scores.speed >= 80 && <li>속도 준수가 우수합니다</li>}
                {analysisResults.scores.laneKeeping >= 80 && <li>차선 유지가 안정적입니다</li>}
                {analysisResults.scores.steeringStability >= 80 && <li>조향 조작이 부드럽습니다</li>}
                {analysisResults.scores.braking >= 80 && <li>브레이킹 패턴이 안전합니다</li>}
                {analysisResults.scores.followingDistance >= 80 && <li>안전한 차간거리를 유지합니다</li>}
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-gray-700 mb-2">개선점</h4>
              <ul className="space-y-1 text-red-600">
                {analysisResults.scores.speed < 60 && <li>속도 준수에 더 주의가 필요합니다</li>}
                {analysisResults.scores.laneKeeping < 60 && <li>차선 유지 연습이 필요합니다</li>}
                {analysisResults.scores.steeringStability < 60 && <li>더 부드러운 조향 조작을 연습하세요</li>}
                {analysisResults.scores.braking < 60 && <li>급제동을 줄이고 부드러운 제동을 연습하세요</li>}
                {analysisResults.scores.followingDistance < 60 && <li>안전한 차간거리 확보에 신경써주세요</li>}
                {analysisResults.basic.speedViolations > 50 && <li>제한속도 준수 의식을 높여주세요</li>}
                {analysisResults.laneKeeping.laneDeviationRate > 10 && <li>전방 주시와 차선 유지에 집중하세요</li>}
              </ul>
            </div>
          </div>
        </div>

        {/* 결과 다운로드 버튼 */}
        <div className="text-center">
          <button 
            onClick={() => {
              const results = {
                fileName: fileName,
                timestamp: new Date().toISOString(),
                overallScore: analysisResults.scores.overall,
                grade: getGrade(analysisResults.scores.overall),
                detailedResults: analysisResults
              };
              
              const dataStr = JSON.stringify(results, null, 2);
              const dataBlob = new Blob([dataStr], {type: 'application/json'});
              const url = URL.createObjectURL(dataBlob);
              const link = document.createElement('a');
              link.href = url;
              link.download = `driving_analysis_${new Date().toISOString().split('T')[0]}.json`;
              link.click();
            }}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors duration-200 font-medium"
          >
            분석 결과 다운로드
          </button>
        </div>
      </div>
    </div>
  );
};

export default DrivingAnalyzer;